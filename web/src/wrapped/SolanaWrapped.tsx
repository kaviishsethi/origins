// Solana Wrapped: two collector packs over one living backplate.
//
// `/` lands straight on the sealed Solana pack (nine dated moments of the last 12 months, the last
// a Holo); a two-option switch above it opens the Wallet Pack picker (paste, a pre-warmed sample, or a
// read-only connect). `/?wallet=` opens that wallet's sealed pack, which charges while the server
// scans and unlocks once its adaptive deck is built. Three stages either way: the sealed foil booster
// (drag across the perforation, click, Space/Enter or the Rip Pack button), the card-by-card reveal
// (one primary CTA per screen; the Holo arrives face-down and flips into its share rail), and the binder
// spread of every card.
//
// Behind the stage, the Moran aurora: grayscale blobs drawn at quarter resolution, blurred, remapped
// through the active card's tritone with a component-transfer table and warped by static noise, then
// scaled up under a 12 fps film grain. Each card recolours the whole screen; the cards, charts and type
// in front stay flat vector. Every figure comes from wrappedDeck.ts; this file only stages it. Motion is
// transform / opacity / clip-path only, and reduced motion freezes the aurora and renders cards still.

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
  type ReactNode,
  type RefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ExtinctionLabData, RwaBiomeData, SampleWalletMeta, WorldData } from '../../../shared/types.ts';
import { AnimatedCreature, sound } from '../anim/index.ts';
import { AMBIENT_CHAPTER } from '../anim/soundEngine.ts';
import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import markUrl from '../art/gecko/mark.svg';
import { useViewport } from '../hooks/useViewport.ts';
import { ArrowIcon } from '../ui/icons.tsx';
import { isTypingTarget } from '../ui/keys.ts';
import { WalletLedgerDrawer } from '../wallet/WalletLedgerDrawer.tsx';
import { prefetchShareFont } from '../wallet/exportCard.ts';
import { useWalletLife } from '../wallet/useWalletLife.ts';
import { connectWallet, getWalletOptions, isSolanaAddress, type WalletId } from '../wallet/walletConnect.ts';
import { buildPriceSampler, computeLogBounds } from '../world/terrain.ts';
import { ParallaxStage, type ParallaxSceneSpec, type ParallaxTransitionSpec } from '../parallax/ParallaxStage.tsx';
import { CollectorStudio } from './CollectorStudio.tsx';
import { MechanicalOdometer } from './MechanicalOdometer.tsx';
import { WrappedJourney } from './WrappedJourney.tsx';
import {
  collectorCardFileName,
  downloadCollectorCard,
  renderCollectorCardBlob,
  sanitizeDeckForExport,
  type CollectorPrivacy,
} from './exportCollectorCard.ts';
import {
  PALETTES,
  WRAPPED_YEAR_DAYS,
  buildSolanaWrappedDeck,
  buildWalletWrappedDeck,
  effectiveCloseDate,
  wrappedYearDaily,
  type CardAccent,
  type CardPalette,
  type WrappedCard,
  type WrappedChart,
  type WrappedDeck,
  type WrappedPackKind,
} from './wrappedDeck.ts';
import { buildJourneyStops, type JourneyEffect, type JourneySoundCue } from './wrappedJourney.ts';
import '../styles/wrapped.css';
import './wrappedParallax.css';

const WRAPPED_VAULT_SCENES: readonly ParallaxSceneSpec[] = [
  {
    id: 'wrapped-vault',
    sceneSrc: '/parallax/w3-scene-3840.webp',
    midSrc: '/parallax/w3-mid-3840.webp',
    nearSrc: '/parallax/w3-near-3840.webp',
    sceneMotion: { baseScale: 1.06, scaleDelta: 0.04, pointerX: -0.45, pointerY: -0.3, energyScale: 0.045 },
    midMotion: { baseScale: 1.06, scaleDelta: 0.08, baseY: 1.8, pointerX: 0.8, pointerY: 0.45, energyScale: 0.09, energyY: 2.2 },
    nearMotion: { baseScale: 1.08, scaleDelta: 0.14, pointerX: 1.45, pointerY: 0.8, energyScale: 0.16 },
  },
];

const NO_TRANSITIONS: readonly ParallaxTransitionSpec[] = [];

/** Pure flat-vector Kurzgesagt celestial orbital rings + sunburst behind the pack and Holo finale. */
function CosmicPortal({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 600 600" fill="none" aria-hidden>
      <defs>
        <radialGradient id="wr-portal-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f4b942" stopOpacity="0.42" />
          <stop offset="38%" stopColor="#4fd1a5" stopOpacity="0.16" />
          <stop offset="72%" stopColor="#f07167" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#15122a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="wr-portal-core" cx="300" cy="300" r="215" fill="url(#wr-portal-glow)" />
      <g className="wr-portal-rays">
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d="M300 300 L286 36 L314 36 Z"
            fill={i % 3 === 0 ? '#f4b942' : i % 3 === 1 ? '#4fd1a5' : '#f07167'}
            fillOpacity={i % 2 === 0 ? '0.11' : '0.06'}
            transform={`rotate(${i * 30} 300 300)`}
          />
        ))}
      </g>
      <g className="wr-portal-ring-outer">
        <circle cx="300" cy="300" r="264" stroke="#f4b942" strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="10 14" />
        <circle cx="300" cy="36" r="6" fill="#f4b942" />
        <circle cx="564" cy="300" r="4.5" fill="#4fd1a5" />
        <circle cx="113" cy="487" r="4" fill="#f07167" />
      </g>
      <g className="wr-portal-ring-mid">
        <circle cx="300" cy="300" r="214" stroke="#4fd1a5" strokeOpacity="0.38" strokeWidth="1.5" strokeDasharray="4 10" />
        <circle cx="300" cy="86" r="5" fill="#4fd1a5" />
        <circle cx="115" cy="193" r="3.5" fill="#f4f1ea" />
        <circle cx="485" cy="407" r="4.5" fill="#f4b942" />
      </g>
      <g className="wr-portal-ring-inner">
        <circle cx="300" cy="300" r="168" stroke="#f4b942" strokeOpacity="0.46" strokeWidth="2" />
        <polygon points="300,124 306,134 300,144 294,134" fill="#f4b942" />
        <polygon points="300,456 305,466 300,476 295,466" fill="#f4f1ea" />
      </g>
    </svg>
  );
}

type Stage = 'sealed' | 'reveal' | 'spread';

export interface SolanaWrappedProps {
  world: WorldData;
  /** The app's shared wallet (`?wallet=`, the top bar's pill, or picked here): its pack opens instead of Solana's. */
  address: string | null;
  onPick: (address: string) => void;
  /** The app's top bar, rendered at fixed viewport anchors. */
  topBar: ReactNode;
  /** Bumped by the top bar's wallet pill: open the Wallet Pack (its picker when there is no wallet). */
  walletRequest: number;
  /** The funnel to Solana Stories. */
  onShorts: () => void;
}

const ACCENT: Record<CardAccent, string> = {
  amber: '#f4b942',
  gold: '#f4b942',
  teal: '#4fd1a5',
  sky: '#6ea8fe',
  coral: '#f07167',
};
const GOLD = '#f4b942';
const TEAL = '#4fd1a5';

/** The sealed packs' own moods before any card is out. */
const SOLANA_PACK_PALETTE: CardPalette = ['#f4b942', '#ff7a59', '#1a1433'];
const WALLET_PACK_PALETTE: CardPalette = PALETTES.intro;

/** Tear progress past which the foil gives way on its own. */
const TEAR_THRESHOLD = 0.68;
/** A click or key rip slices the seam 0 → 1 in this long before the burst. */
const SWEEP_MS = 220;
/** Burst → Card 01: cap shear, supernova shockwaves and sparks (beat 1), then the deck rising out of the pouch (beat 2). */
const RIP_MS = 820;
const RIP_MS_REDUCED = 120;
/** The seam sits this far down the pack. */
const SEAM = 0.17;
/** The Holo waits face-down this long before it flips on its own. */
const SUSPENSE_MS = 720;
/** Boss flip: the face turns forward (chime, burst, data) at APEX; the rail follows at END. */
const BOSS_APEX_MS = 280;
const BOSS_END_MS = 700;
/** The apex burst's ring and stars are done 280 + 820 ms after the flip starts. */
const BURST_MS = 1150;
/** Cards face forward about halfway through their 520 ms flip. */
const ENTER_FACE_MS = 240;
/** Four ring pulses, 120 ms apart, 900 ms each: unmounted once the last has faded. */
const RINGS_MS = 900 + 3 * 120 + 80;
const STORY_MS = 7500;

const pad2 = (n: number) => String(n).padStart(2, '0');

function playStopCue(cue: JourneySoundCue): void {
  // Summit and impact cues fire from WrappedJourney's onEffectPeak so audio lands on the flag/meteor frame.
  // Alpenglow fires from ClockRings when its 150ms pulse lands.
  if (cue === 'hatch') sound.playEggCrack();
  else if (cue === 'rare') sound.playCardFlip(true);
  else if (cue === 'card') sound.playCardFlip(false);
}


function isControlTarget(target: EventTarget | null, allowChart = false): boolean {
  return target instanceof Element && (
    !!target.closest('button, a, input, select, textarea, [role=button], [role=slider], [tabindex], .wr-visual.is-rhythm, .wr-visual.is-clock, .wr-visual.is-rings, .wr-journey')
    || (!allowChart && !!target.closest('.wr-visual.is-chart'))
  );
}

/** Background JSON with a null fallback: a slow or missing payload never blocks the pack. */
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

const shareUrl = (deck: WrappedDeck, card?: WrappedCard, privacy?: CollectorPrivacy): string => {
  const url = new URL('/wrapped', window.location.origin);
  const redacted = deck.kind === 'wallet' && (privacy?.hideAddress || privacy?.hideAmounts);
  if (deck.kind === 'wallet' && deck.address && !redacted) url.searchParams.set('wallet', deck.address);
  if (card && !redacted) url.searchParams.set('card', card.id);
  return url.href;
};

const easeInOutQuad = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

function paletteVars(palette: CardPalette): CSSProperties {
  return { '--p1': palette[0], '--p2': palette[1], '--p3': palette[2], '--accent': palette[0] } as CSSProperties;
}

/** Four flat rings expanding out from behind the card each time a new one lands. */
function ConcentricRings({ color, triggerKey, delayMs = 0 }: { color: string; triggerKey: string; delayMs?: number }) {
  const [live, setLive] = useState(true);
  useEffect(() => {
    setLive(true);
    const t = window.setTimeout(() => setLive(false), RINGS_MS + delayMs);
    return () => window.clearTimeout(t);
  }, [triggerKey, delayMs]);
  if (!live) return null;
  return (
    <svg key={triggerKey} className="wr-rings" viewBox="-100 -100 200 200" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          r="60"
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          style={{ animationDelay: `${delayMs + i * 120}ms` }}
        />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

export function SolanaWrapped({ world, address, onPick, topBar, walletRequest, onShorts }: SolanaWrappedProps) {
  const { desktop, reducedMotion } = useViewport();
  /** Live 0..1 reactivity ref driving the 4K Cosmic Vault's 3-plane camera dolly during pack tear & rip. */
  const vaultEnergyRef = useRef(0);
  const [packKind, setPackKind] = useState<WrappedPackKind>(address ? 'wallet' : 'solana');
  const [stage, setStage] = useState<Stage>('sealed');
  const deepLink = useRef(new URLSearchParams(window.location.search).get('card'));
  const shareInFlightRef = useRef(false);
  const [cardIndex, setCardIndex] = useState(0);
  /** Furthest card reached in this pack: the story bars and ridge beacons can jump back to any of them. */
  const [maxSeen, setMaxSeen] = useState(0);
  /** The Holo boss pull plays once per ripped pack. */
  const [holoRevealed, setHoloRevealed] = useState(false);
  /** True once the Holo card hits its flip apex (when the ridge cameo & chime land). */
  const [finaleApex, setFinaleApex] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [ripping, setRipping] = useState(false);
  const [pickerOverride, setPickerOverride] = useState(false);
  const [privacy, setPrivacy] = useState<CollectorPrivacy>({ hideAmounts: false, hideAddress: false });
  const [scrubTs, setScrubTs] = useState<number | null>(null);
  const [celebrateTick, setCelebrateTick] = useState(0);

  const rwa = useOptionalJson<RwaBiomeData>('/api/rwa');
  const lab = useOptionalJson<ExtinctionLabData>('/api/extinction-lab');
  // Warm the embedded Outfit font so the share PNG is instant.
  useEffect(() => prefetchShareFont(), []);

  const wallet = useWalletLife(packKind === 'wallet' && !pickerOverride ? address : null);
  const { life } = wallet;

  const resetPack = useCallback(() => {
    vaultEnergyRef.current = 0;
    setCardIndex(0);
    setMaxSeen(0);
    setHoloRevealed(false);
    setFinaleApex(false);
    setStudioOpen(false);
    setRipping(false);
    setStage('sealed');
  }, []);

  // A picked wallet (paste, sample, connect, shared link or the ledger's Compare) opens its sealed pack.
  const previousAddress = useRef(address);
  useEffect(() => {
    const changed = previousAddress.current !== address;
    previousAddress.current = address;
    if (!address || !changed) return;
    setPickerOverride(false);
    setPackKind('wallet');
    resetPack();
  }, [address, resetPack]);

  const solanaDeck = useMemo(() => buildSolanaWrappedDeck(world, rwa, lab), [world, rwa, lab]);
  const walletDeck = useMemo(() => (life ? buildWalletWrappedDeck(life, world) : null), [life, world]);
  const deck = packKind === 'solana' ? solanaDeck : walletDeck;
  const journeyDeck = deck ?? solanaDeck;
  const stops = useMemo(() => buildJourneyStops(journeyDeck, world), [journeyDeck, world]);
  const picking = packKind === 'wallet' && (!address || pickerOverride);
  const last = deck ? deck.cards.length - 1 : 0;
  const activePrivacy = useMemo<CollectorPrivacy>(
    () => (packKind === 'wallet' ? privacy : { hideAmounts: false, hideAddress: false }),
    [packKind, privacy],
  );

  useLayoutEffect(() => {
    if (!deck || !deepLink.current || deck.kind !== (address ? 'wallet' : 'solana')) return;
    const index = deck.cards.findIndex((card) => card.id === deepLink.current);
    deepLink.current = null;
    if (index < 0) return;
    setCardIndex(index);
    setMaxSeen(index);
    if (index === deck.cards.length - 1) setFinaleApex(true);
    setStage('reveal');
  }, [address, deck]);

  // A reveal without a deck (the wallet was cleared mid-pack) falls back to its sealed stage.
  useEffect(() => {
    if (!deck && stage !== 'sealed') resetPack();
  }, [deck, stage, resetPack]);

  // Switching packs keeps the shared wallet; the top bar's pill is where it is cleared.
  const choosePack = useCallback(
    (kind: WrappedPackKind) => {
      setLedgerOpen(false);
      setStudioOpen(false);
      if (kind === 'solana') setPickerOverride(false);
      setPackKind(kind);
      resetPack();
    },
    [resetPack],
  );

  const handledRequest = useRef(0);
  useEffect(() => {
    if (walletRequest <= handledRequest.current) return;
    handledRequest.current = walletRequest;
    setPickerOverride(false);
    choosePack('wallet');
  }, [walletRequest, choosePack]);

  useEffect(() => {
    if (stage !== 'sealed') {
      vaultEnergyRef.current = stage === 'reveal' && cardIndex === last ? 0.55 : 0.28;
    }
  }, [stage, cardIndex, last]);

  const activeStop = stage === 'reveal' ? stops[cardIndex] : stage === 'spread' ? stops[stops.length - 1] : undefined;

  // Crossfade era ambient bed when walking through cards; reset only on unmount to avoid bed rebuilds.
  useEffect(() => {
    if (stage === 'reveal' && activeStop?.eraId) sound.setChapter(activeStop.eraId);
    else sound.setChapter(AMBIENT_CHAPTER);
  }, [stage, activeStop?.eraId]);
  useEffect(() => () => sound.setChapter(AMBIENT_CHAPTER), []);

  // Play non-effect card cues on arrival; summit/impact cues fire from WrappedJourney's onEffectPeak.
  useEffect(() => {
    if (stage !== 'reveal' || !deck || !activeStop) return;
    if (cardIndex === deck.cards.length - 1) return;
    const timer = window.setTimeout(() => playStopCue(activeStop.soundCue), 70);
    return () => window.clearTimeout(timer);
  }, [stage, deck, cardIndex, activeStop]);

  const onEffectPeak = useCallback((effect: JourneyEffect) => {
    if (effect === 'impact') sound.playImpact();
    else if (effect === 'summit') sound.playSummit();
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (!deck) return;
      const next = Math.max(0, Math.min(last, index));
      if (next === cardIndex) return;
      if (next !== last) setFinaleApex(false);
      setCardIndex(next);
      setMaxSeen((m) => Math.max(m, next));
    },
    [deck, cardIndex, last],
  );

  const walletCharging = packKind === 'wallet' && !picking && !walletDeck && !wallet.error;
  const chargingPct = walletCharging ? Math.max(4, Math.min(100, wallet.progress?.percent ?? 8)) : null;

  const packPalette = packKind === 'solana' ? SOLANA_PACK_PALETTE : WALLET_PACK_PALETTE;
  const activePalette: CardPalette =
    stage === 'reveal' && deck
      ? deck.cards[cardIndex]?.palette ?? packPalette
      : stage === 'spread' && deck
        ? deck.cards[last].palette ?? packPalette
        : packPalette;

  const year = (world.latestDate || world.generatedAt).slice(0, 4);
  const finaleCreature = deck?.personaId;

  return (
    <>
      {topBar}
      <ParallaxStage
        scenes={WRAPPED_VAULT_SCENES}
        transitions={NO_TRANSITIONS}
        trackDvh={100}
        initialP={0}
        locked={stage !== 'sealed'}
        lockedP={0}
        energyRef={vaultEnergyRef}
        className="wr-px-root"
      >
        {() => (
          <div className="px-beat wr-px-vault is-interactive">
            <div className={`wr-app is-${stage}${picking ? ' is-picking' : ''}`} style={paletteVars(activePalette)}>
              <div className="wr-vault-tint" aria-hidden />
              {stage === 'reveal' && deck && (deck.cards[cardIndex]?.id === 'impact' || deck.cards[cardIndex]?.id === 'worst-day') && (
                <ImpactStormOverlay reducedMotion={reducedMotion} />
              )}
              <div className="wr-scrim" aria-hidden />

              <main className="wr-stage">
                {stage === 'sealed' && (
                  <div className="wr-sealed-wrap">
                    <PackSwitch kind={packKind} year={year} onChoose={choosePack} />
                    {picking ? (
                      <WalletPicker
                        onPick={(next) => {
                          setPickerOverride(false);
                          onPick(next);
                        }}
                      />
                    ) : packKind === 'solana' ? (
                      <SealedStage
                        key="solana"
                        kind="solana"
                        title={solanaDeck.packTitle}
                        subtitle={solanaDeck.packSubtitle}
                        packName={`Solana ${year}`}
                        stamp={solanaDeck.packStamp}
                        colors={solanaDeck.cards.map((c) => c.palette?.[0] ?? ACCENT[c.accent])}
                        reducedMotion={reducedMotion}
                        active
                        onTearChange={(t) => { vaultEnergyRef.current = t; }}
                        onRipStart={() => {
                          vaultEnergyRef.current = 1;
                          setRipping(true);
                        }}
                        onRipped={() => {
                          setRipping(false);
                          setStage('reveal');
                        }}
                      />
                    ) : (
                      <SealedStage
                        key={`wallet:${address ?? ''}`}
                        kind="wallet"
                        title="Your Wallet Pack"
                        subtitle={walletDeck ? walletDeck.packSubtitle : `${address ? `${address.slice(0, 4)}...${address.slice(-4)}` : ''} · your last 12 months`}
                        packName="Wallet"
                        stamp={address ? `${address.slice(0, 4)}...${address.slice(-4)}` : ''}
                        colors={walletDeck ? walletDeck.cards.map((c) => c.palette?.[0] ?? ACCENT[c.accent]) : []}
                        count={walletDeck?.cards.length}
                        reducedMotion={reducedMotion}
                        active
                        onTearChange={(t) => { vaultEnergyRef.current = t; }}
                        status={walletDeck ? null : wallet.error ? { error: wallet.error } : { progress: wallet.progress }}
                        onRetry={wallet.reset}
                        onChangeWallet={() => setPickerOverride(true)}
                        onSolana={() => choosePack('solana')}
                        onRipStart={() => {
                          vaultEnergyRef.current = 1;
                          setRipping(true);
                        }}
                        onRipped={() => {
                          setRipping(false);
                          setStage('reveal');
                        }}
                      />
                    )}
                  </div>
                )}

                {stage === 'reveal' && deck && (
                  <RevealStage
                    deck={deck}
                    shareInFlightRef={shareInFlightRef}
                    world={world}
                    privacy={activePrivacy}
                    index={cardIndex}
                    maxSeen={maxSeen}
                    holoRevealed={holoRevealed}
                    onHoloRevealed={() => setHoloRevealed(true)}
                    onFinaleApex={() => {
                      vaultEnergyRef.current = 0.85;
                      setFinaleApex(true);
                    }}
                    desktop={desktop}
                    reducedMotion={reducedMotion}
                    onGo={goTo}
                    ledgerOpen={ledgerOpen}
                    studioOpen={studioOpen}
                    onOpenStudio={() => setStudioOpen(true)}
                    onSpread={() => setStage('spread')}
                    onRipAgain={resetPack}
                    onWalletPack={() => choosePack('wallet')}
                    onShorts={onShorts}
                    onLedger={life && packKind === 'wallet' ? () => setLedgerOpen(true) : undefined}
                    onScrubTs={setScrubTs}
                    onCelebrate={() => setCelebrateTick((n) => n + 1)}
                  />
                )}

                {stage === 'spread' && deck && (
                  <SpreadStage
                    deck={deck}
                    shareInFlightRef={shareInFlightRef}
                    world={world}
                    privacy={activePrivacy}
                    reducedMotion={reducedMotion}
                    onOpenStudio={() => setStudioOpen(true)}
                    onInspect={(i) => {
                      setCardIndex(i);
                      setMaxSeen(last);
                      setHoloRevealed(true);
                      setFinaleApex(i === last);
                      setStage('reveal');
                    }}
                    onRipAgain={resetPack}
                    onShorts={onShorts}
                  />
                )}
              </main>

              {!picking && (
                <div className="wr-journey-band">
                  <WrappedJourney
                    world={world}
                    deck={journeyDeck}
                    stage={stage}
                    activeIndex={cardIndex}
                    maxSeen={maxSeen}
                    palette={activePalette}
                    ripping={ripping}
                    chargingPct={chargingPct}
                    finaleCreature={finaleCreature}
                    finaleRevealed={stage === 'spread' || (stage === 'reveal' && cardIndex === last && finaleApex)}
                    scrubTs={stage === 'reveal' ? scrubTs : null}
                    celebrateTick={celebrateTick}
                    reducedMotion={reducedMotion}
                    onEffectPeak={onEffectPeak}
                    onJumpCard={(i) => {
                      if (stage === 'reveal' && i <= maxSeen) goTo(i);
                    }}
                  />
                  {stage === 'sealed' && !walletCharging && !ripping && (
                    <span className="wr-journey-hint" aria-hidden>
                      Drag the 2026 ridge
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </ParallaxStage>

      {deck && (
        <CollectorStudio
          deck={deck}
          world={world}
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          privacy={activePrivacy}
          onPrivacyChange={setPrivacy}
        />
      )}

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
    </>
  );
}

// ---------------------------------------------------------------------------
// Pack switch + Wallet Pack picker
// ---------------------------------------------------------------------------

function PackSwitch({ kind, year, onChoose }: { kind: WrappedPackKind; year: string; onChoose: (k: WrappedPackKind) => void }) {
  return (
    <div className="wr-switch" role="tablist" aria-label="Choose a pack">
      <button type="button" role="tab" aria-selected={kind === 'solana'} className={kind === 'solana' ? 'is-on' : ''} onClick={() => kind !== 'solana' && onChoose('solana')}>
        Solana {year}
      </button>
      <button type="button" role="tab" aria-selected={kind === 'wallet'} className={kind === 'wallet' ? 'is-on' : ''} onClick={() => kind !== 'wallet' && onChoose('wallet')}>
        Your Wallet
      </button>
    </div>
  );
}

function WalletPicker({ onPick }: { onPick: (address: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleWalletMeta[] | null>(null);
  const [connecting, setConnecting] = useState<WalletId | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const connectSeq = useRef(0);
  const walletOptions = useMemo(() => getWalletOptions().filter((o) => o.id !== 'injected'), []);

  useEffect(() => () => { connectSeq.current += 1; }, []);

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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = value.trim();
    if (!isSolanaAddress(clean)) {
      setError('Paste a Solana address: base58, 32–44 characters.');
      inputRef.current?.focus();
      return;
    }
    connectSeq.current += 1;
    setConnecting(null);
    setError(null);
    onPick(clean);
  };

  const connect = async (id: WalletId, name: string, installed: boolean) => {
    if (!installed) {
      setError(`${name} isn’t installed here. Paste an address or open a sample.`);
      return;
    }
    const seq = ++connectSeq.current;
    setConnecting(id);
    setError(null);
    try {
      const addr = await connectWallet(id);
      if (connectSeq.current === seq) onPick(addr);
    } catch (err) {
      if (connectSeq.current === seq) setError(err instanceof Error ? err.message : 'Could not connect read-only.');
    } finally {
      if (connectSeq.current === seq) setConnecting(null);
    }
  };

  return (
    <section className="wr-picker" aria-labelledby="wr-picker-title">
      <div className="wr-picker-head">
        <h1 id="wr-picker-title">Your Wallet Pack</h1>
        <p>Your last 12 months on Solana, ripped as a collector pack.</p>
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
      <div className="wr-picker-row">
        <span className="wr-picker-label">Sample packs</span>
        <div className="wr-chips">
          {samples === null && <span className="wr-muted">Warming three real wallets…</span>}
          {samples?.length === 0 && <span className="wr-muted">Samples are still warming up.</span>}
          {samples?.map((s) => (
            <button
              key={s.id}
              type="button"
              className="wr-chip"
              onClick={() => {
                connectSeq.current += 1;
                setConnecting(null);
                onPick(s.address);
              }}
              title={s.blurb}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="wr-picker-row">
        <span className="wr-picker-label">Connect</span>
        <div className="wr-chips">
          {walletOptions.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`wr-chip is-quiet${o.provider ? ' is-detected' : ''}`}
              onClick={() => void connect(o.id, o.name, Boolean(o.provider))}
              disabled={connecting !== null}
            >
              {connecting === o.id ? 'Connecting…' : o.name}
            </button>
          ))}
        </div>
      </div>
      <p className="wr-picker-note">Read-only · no signatures</p>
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

function PackArt({ kind, title, stamp, count }: { kind: WrappedPackKind; title: string; stamp: string; count?: number }) {
  const uid = useId().replace(/:/g, '');
  const accent = kind === 'solana' ? GOLD : '#6ea8fe';
  const second = kind === 'solana' ? '#f4f1ea' : TEAL;
  const top = kind === 'solana' ? '#3a2a5e' : '#1d2b55';
  return (
    <svg className="wr-pack-svg" viewBox="0 0 286 416" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`b${uid}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor="#120f26" />
        </linearGradient>
        <linearGradient id={`f${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={accent} stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff6dc" stopOpacity="0.16" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <rect width="286" height="416" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#c${uid})`}>
        <rect width="286" height="416" fill={`url(#b${uid})`} />
        {/* Foil: flat ivory bands and one soft specular sheet. */}
        <path d="M-40 250 L180 -20 L230 -20 L10 250Z M60 430 L330 100 L350 100 L80 430Z" fill="#f4f1ea" opacity="0.06" />
        <rect width="286" height="416" fill={`url(#f${uid})`} />
        <circle cx="143" cy="196" r="92" fill={accent} opacity="0.1" />
        <circle cx="143" cy="196" r="72" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="1.2" />
        <circle cx="143" cy="196" r="58" fill={accent} />
        <path d="M40 258 L88 210 L112 228 L150 176 L186 214 L206 198 L250 258Z" fill="#120f26" />
        <path d="M40 258 L88 210 L112 228 L150 176 L186 214 L206 198 L250 258" fill="none" stroke={second} strokeWidth="2.4" strokeLinejoin="round" opacity="0.9" />
        <rect x="40" y="258" width="206" height="2" fill={second} opacity="0.5" />
        <svg x="112" y="112" width="62" height="41" viewBox="31 -54 53 35">
          <ArtSprite name="mark" />
        </svg>
        <text x="143" y="100" textAnchor="middle" className="wr-pack-kicker" fill={second}>
          SOLANA WRAPPED
        </text>
        <text x="143" y="312" textAnchor="middle" className="wr-pack-title" fill="#f4f1ea">
          {title}
        </text>
        <text x="143" y="338" textAnchor="middle" className="wr-pack-sub" fill={accent}>
          {count ? `${count} COLLECTOR CARDS` : 'COLLECTOR PACK'}
        </text>
        <text x="143" y="372" textAnchor="middle" className="wr-pack-stamp" fill="#f4f1ea" opacity="0.72">
          {stamp}
        </text>
        <path d={crimp(0, 26, true)} fill={accent} />
        <path d={crimp(390, 416, false)} fill={accent} />
        {Array.from({ length: 47 }, (_, i) => (
          <g key={i} opacity="0.22" fill="#120f26">
            <rect x={3 + i * 6} y="2" width="1.6" height="20" />
            <rect x={3 + i * 6} y="394" width="1.6" height="20" />
          </g>
        ))}
        <rect width="286" height="416" fill="none" stroke="#f4f1ea" strokeOpacity="0.14" strokeWidth="2" rx="12" />
      </g>
    </svg>
  );
}

const STORM_STREAKS = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 49 + 23) % 1280,
  y: (i * 83 + 17) % 620,
  len: 44 + (i % 5) * 18,
  op: 0.14 + (i % 4) * 0.06,
}));

/** Flat-vector Origins storm atmosphere for crash slides: diagonal crimson rain + storm horizon glow. */
function ImpactStormOverlay({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      className={`wr-storm-overlay${reducedMotion ? ' is-still' : ''}`}
      viewBox="0 0 1280 800"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="wr-storm-glow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6b1420" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#350c1a" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#100d24" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1280" height="800" fill="url(#wr-storm-glow)" />
      <g className="wr-storm-rain" stroke="#ff9a90" strokeWidth="1.4" strokeLinecap="round">
        {STORM_STREAKS.map((s, i) => (
          <line key={i} x1={s.x} y1={s.y} x2={s.x - s.len * 0.34} y2={s.y + s.len} opacity={s.op} />
        ))}
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Stage 1 · The sealed pack and the rip
// ---------------------------------------------------------------------------

// Beat 1 of the rip: 24 flat geometric shards (diamonds, 4-point stars, slivers) thrown off along the
// seam, mostly upward. Deterministic so every rip reads the same.
const SPARK_COLORS = [GOLD, '#f4f1ea', TEAL, '#6ea8fe'];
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

type SealedStatus = null | { error: string } | { progress: { percent: number; message: string } | null };

function SealedStage({
  kind,
  title,
  subtitle,
  packName,
  stamp,
  colors,
  count = colors.length,
  reducedMotion,
  active = true,
  onTearChange,
  status = null,
  onRetry,
  onChangeWallet,
  onSolana,
  onRipStart,
  onRipped,
}: {
  kind: WrappedPackKind;
  title: string;
  subtitle: string;
  packName: string;
  stamp: string;
  /** One pouch-card edge per card (each card's own bright tone). */
  colors: string[];
  count?: number;
  reducedMotion: boolean;
  /** True only when the Collector Vault beat is visible, so Space/Enter scrolls on earlier beats. */
  active?: boolean;
  /** Fires continuously at 60fps as tear progresses 0..1 so the 4K Cosmic Vault dollies in live. */
  onTearChange?: (t: number) => void;
  /** Wallet pack only: still scanning (progress) or failed (error). Null once the deck is ready. */
  status?: SealedStatus;
  onRetry?: () => void;
  onChangeWallet?: () => void;
  onSolana?: () => void;
  onRipStart?: () => void;
  onRipped: () => void;
}) {
  const packRef = useRef<HTMLDivElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  // Tear progress lives on the pack & portal stage as --tear (no React render per pointer move or sweep frame).
  const tearRef = useRef(0);
  const busy = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<RipPhase>('idle');
  const drag = useRef<{ x: number; y: number; w: number; id: number; moved: boolean } | null>(null);
  const timer = useRef(0);
  const crackTimer = useRef(0);
  const raf = useRef(0);
  const locked = status !== null;
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(crackTimer.current);
      cancelAnimationFrame(raf.current);
    },
    [],
  );

  const setTear = useCallback(
    (t: number) => {
      tearRef.current = t;
      const val = t.toFixed(4);
      packRef.current?.style.setProperty('--tear', val);
      stageWrapRef.current?.style.setProperty('--tear', val);
      onTearChange?.(t);
    },
    [onTearChange],
  );

  const burst = useCallback(() => {
    setTear(1);
    setPhase('burst');
    onRipStart?.();
    crackTimer.current = window.setTimeout(() => sound.playEggCrack(), 110);
    timer.current = window.setTimeout(onRipped, reducedMotion ? RIP_MS_REDUCED : RIP_MS);
  }, [setTear, onRipStart, onRipped, reducedMotion]);

  /** Drag past the threshold, a click, Space, Enter or the button: finish the slice, then burst. */
  const rip = useCallback(() => {
    if (busy.current || locked) return;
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
  }, [reducedMotion, burst, setTear, locked]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || isControlTarget(e.target)) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        rip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, rip]);

  const setHoverTilt = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (reducedMotion || busy.current || locked || e.pointerType !== 'mouse') return;
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
      e.currentTarget.style.setProperty('--rx', `${(-ny * 9).toFixed(2)}deg`);
      e.currentTarget.style.setProperty('--ry', `${(nx * 11).toFixed(2)}deg`);
      e.currentTarget.style.setProperty('--shx', `${(50 + nx * 32).toFixed(1)}%`);
      e.currentTarget.style.setProperty('--shy', `${(50 + ny * 32).toFixed(1)}%`);
      e.currentTarget.style.setProperty('--hover', '1');
    },
    [locked, reducedMotion],
  );

  const resetHoverTilt = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--rx', '0deg');
    e.currentTarget.style.setProperty('--ry', '0deg');
    e.currentTarget.style.setProperty('--hover', '0');
  }, []);

  // Press anywhere on the pack: a drag tears along the seam; a press without a drag (a click) rips it.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (busy.current || locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, w: rect.width, id: e.pointerId, moved: false };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    setHoverTilt(e);
    const d = drag.current;
    if (!d || d.id !== e.pointerId || busy.current) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true;
    const p = Math.max(0, Math.min(1, (e.clientX - d.x) / (d.w * 0.9)));
    if (p > tearRef.current) setTear(p);
    if (p >= TEAR_THRESHOLD) rip();
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (busy.current) return;
    if (!d.moved && e.type === 'pointerup') rip();
    else setTear(0); // an unfinished tear springs back
  };

  const style = { '--seam': `${SEAM * 100}%` } as CSSProperties;
  const live = dragging || phase === 'sweep';
  const progress = status && 'progress' in status ? status.progress : null;
  const error = status && 'error' in status ? status.error : null;
  const charging = locked && !error;

  const subParts = subtitle.includes(' · ') ? subtitle.split(' · ') : null;

  return (
    <section className={`wr-sealed is-${kind}`} aria-labelledby="wr-title">
      <div className="wr-sealed-head">
        <h1 id="wr-title">{title}</h1>
        <p>
          {subParts && subParts.length === 2 ? (
            <>
              <span className="wr-sub-part">{subParts[0]}</span>
              <span className="wr-sub-dot" aria-hidden> · </span>
              <span className="wr-sub-part">{subParts[1]}</span>
            </>
          ) : (
            subtitle
          )}
        </p>
      </div>

      <div ref={stageWrapRef} className={`wr-pack-stage${phase === 'burst' ? ' is-burst' : ''}`}>
        {!reducedMotion && <CosmicPortal className="wr-cosmic-portal" />}
        {!reducedMotion && phase === 'burst' && (
          <div className="wr-supernova" aria-hidden>
            <span className="wr-supernova-flash" />
            <span className="wr-shockwave" />
            <span className="wr-shockwave is-mint" />
            <span className="wr-shockwave is-coral" />
          </div>
        )}
        <div
          ref={packRef}
          className={`wr-pack${live ? ' is-dragging' : ''}${phase === 'burst' ? ' is-ripping' : ''}${charging ? ' is-charging' : ''}${error ? ' is-error' : ''}`}
          style={style}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={resetHoverTilt}
          role="button"
          tabIndex={locked ? -1 : 0}
          aria-disabled={locked || undefined}
          aria-label={locked ? `${packName} pack, still sealed` : `Rip the ${packName} pack: ${count} collector cards`}
        >
          <div className="wr-pack-inner" aria-hidden>
            {!reducedMotion && <span className="wr-pack-prism" />}
            {/* Beat 2: the deck rises and fans out of the opened pouch. */}
            <div className="wr-pouch-cards">
              {colors.slice(0, 9).map((c, i, all) => (
                <i key={i} style={{ '--i': i, '--mid': (all.length - 1) / 2, '--c': c } as CSSProperties} />
              ))}
            </div>
            <div className="wr-pack-layer wr-pack-body">
              <PackArt kind={kind} title={packName} stamp={stamp} count={locked ? undefined : count} />
            </div>
            {!reducedMotion && <span className="wr-rip-flare" />}
            <div className="wr-pack-layer wr-pack-cap">
              <PackArt kind={kind} title={packName} stamp={stamp} count={locked ? undefined : count} />
            </div>
            <div className="wr-seam">
              <span className="wr-tear-bloom" />
              <span className="wr-tear-beam" />
              {!locked && (
                <span className="wr-tear-track">
                  <span className="wr-tear-tab" />
                </span>
              )}
            </div>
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
          {phase === 'idle' && !locked && (
            <span className="wr-tear-hint" aria-hidden>
              Drag across to tear <ArrowIcon />
            </span>
          )}
        </div>
      </div>

      <div className="wr-sealed-foot">
        {charging ? (
          <div className="wr-charge" role="status" aria-live="polite">
            <div className="wr-charge-bar">
              <span style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, (progress?.percent ?? 4) / 100))})` }} />
            </div>
            <p>
              <span className="wr-tab">{Math.round(progress?.percent ?? 4)}%</span> · {progress?.message ?? 'Reading this wallet…'}
            </p>
            {onSolana && (
              <button type="button" className="wr-text-btn" onClick={onSolana}>
                Switch to Solana 2026
              </button>
            )}
          </div>
        ) : error ? (
          <div className="wr-charge is-error">
            <p className="wr-error" role="alert">
              {error}
            </p>
            <div className="wr-actions-row">
              {onRetry && (
                <button type="button" className="wr-btn wr-btn-primary" onClick={onRetry}>
                  Try again
                </button>
              )}
              {onChangeWallet && (
                <button type="button" className="wr-btn wr-btn-ghost" onClick={onChangeWallet}>
                  Change wallet
                </button>
              )}
              {onSolana && (
                <button type="button" className="wr-btn wr-btn-ghost" onClick={onSolana}>
                  Solana 2026 Pack
                </button>
              )}
            </div>
          </div>
        ) : (
          <button type="button" className="wr-btn wr-btn-gold wr-btn-xl" onClick={rip} disabled={phase !== 'idle'}>
            Rip Pack <ArrowIcon />
          </button>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Card visuals
// ---------------------------------------------------------------------------

/** The card's terrain window over the Wrapped year, tinted in the card's own tritone. */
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
            <stop offset="0" style={{ stopColor: 'color-mix(in srgb, var(--p3) 88%, #000)' }} />
            <stop offset="0.65" style={{ stopColor: 'color-mix(in srgb, var(--p2) 26%, var(--p3))' }} />
            <stop offset="1" style={{ stopColor: 'color-mix(in srgb, var(--p2) 44%, var(--p3))' }} />
          </linearGradient>
        </defs>
        <rect width="400" height="240" fill={`url(#s${uid})`} />
        <circle cx="320" cy="70" r="46" style={{ fill: 'var(--p1)' }} opacity="0.16" />
        <circle cx="320" cy="70" r="22" style={{ fill: 'var(--p1)' }} opacity="0.8" />
        <path d={paths.strata[0]} style={{ fill: 'color-mix(in srgb, var(--p2) 36%, var(--p3))' }} />
        <path d={paths.strata[1]} style={{ fill: 'color-mix(in srgb, var(--p2) 20%, var(--p3))' }} />
        <path d={paths.strata[2]} style={{ fill: 'color-mix(in srgb, var(--p3) 82%, #000)' }} />
      </svg>
      {/* The ridge line draws itself left to right. The stretched viewBox needs a non-scaling stroke,
          which breaks dash lengths, so the draw-on is a clip-path wipe on this overlay instead. */}
      <svg className="wr-terrain wr-terrain-draw" viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden>
        <path d={paths.line} fill="none" stroke="#f4f1ea" strokeOpacity="0.62" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {paths.trail && <path d={paths.trail} fill="none" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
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
      {isCreature ? <AnimatedCreature name={name as CreatureKey} phaseSeed={seed} reducedMotion={reducedMotion} /> : <ArtSprite name="cheer" />}
    </svg>
  );
}

function heroSize(text: string): string {
  // Shrink long hero values so they never wrap: ~0.6em per glyph inside ~88% of the card width.
  return `${Math.min(12.5, 88 / Math.max(1, text.length * 0.6)).toFixed(2)}cqw`;
}

function HeroValue({ card, run, delayMs, mini }: { card: WrappedCard; run: boolean; delayMs: number; mini?: boolean }) {
  const giant = !mini && card.layout === 'giant-number';
  const size = giant ? 'clamp(52px, min(7.6vw, 16.5cqw), 82px)' : heroSize(card.heroValue);
  return (
    <MechanicalOdometer
      value={card.heroValue}
      animate={run && !mini && !!card.countUp}
      delayMs={delayMs}
      fontSize={size}
      onSettle={() => sound.playOdometerTick()}
      className="wr-hero-value wr-tab"
    />
  );
}

/** 12 monthly (or 24 hourly) bars, oldest first: the peak in the card's bright tone with its value pill. */
function RhythmChart({ card, interactive }: { card: WrappedCard; interactive: boolean }) {
  const rhythm = card.rhythm ?? [];
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...rhythm.map((b) => b.value));
  const last = rhythm.length - 1;
  const caption =
    hover !== null && rhythm[hover] ? `${rhythm[hover].label}${rhythm[hover].partial ? ' (partial month)' : ''} · ${rhythm[hover].valueText}` : card.rhythmCaption;
  return (
    <div className="wr-visual is-rhythm">
      <div className="wr-rhythm" style={{ '--cols': rhythm.length } as CSSProperties} onPointerLeave={() => setHover(null)}>
        {rhythm.map((b, i) => {
          const pct = max > 0 ? (b.value / max) * 100 : 0;
          const h = b.value > 0 ? Math.max(3, pct) : 0;
          const anchor = i <= 1 ? ' is-left' : i >= last - 1 ? ' is-right' : '';
          return (
            <span
              key={`${b.label}-${i}`}
              className={`wr-rhythm-col${b.highlight ? ' is-peak' : ''}${b.partial ? ' is-partial' : ''}${hover === i ? ' is-hover' : ''}`}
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
              {rhythm.length <= 13 && <span className={`wr-rhythm-label${i !== 0 && i !== last && i % 2 !== 0 ? ' is-hidden' : ''}`}>{b.label}</span>}
            </span>
          );
        })}
      </div>
      {caption && <p className="wr-rhythm-caption">{caption}</p>}
    </div>
  );
}

/**
 * A notable moment as a chart: shaded event columns (crash week, rally week, NYSE-closed hours), a soft
 * area under a crisp line (or dense impulse spikes), and pinned callouts. The plot stretches with the card,
 * so the line and bands are a stretched SVG while dots, badges and the cursor are HTML placed in percent.
 * Hovering scrubs the series; the footer then reads the hovered point instead of the shade note.
 */
const SHORT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Maps a chart point label like "14 Jan" or "5 Feb" to its matching ridge timestamp.
 *  SOL price charts use CoinGecko midnight-UTC close dates (`effectiveCloseDate`); DeFiLlama/gold charts use UTC day labels. */
function chartLabelToTs(label: string, world: WorldData, useUtcDay: boolean): number | null {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})$/.exec(label.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const mon = SHORT_MONTHS.indexOf(m[2].toLowerCase()) + 1;
  if (mon < 1) return null;
  const suffix = `-${pad2(mon)}-${pad2(day)}`;
  const daily = wrappedYearDaily(world, WRAPPED_YEAR_DAYS);
  for (let i = daily.length - 1; i >= 0; i--) {
    const key = useUtcDay ? new Date(daily[i].ts).toISOString().slice(0, 10) : effectiveCloseDate(daily[i]);
    if (key.endsWith(suffix)) return daily[i].ts;
  }
  return null;
}

function WrappedMomentChart({
  chart,
  accent,
  interactive,
  world,
  isSummit = false,
  useUtcDay = false,
  onScrubTs,
}: {
  chart: WrappedChart;
  accent: string;
  interactive: boolean;
  world: WorldData;
  isSummit?: boolean;
  useUtcDay?: boolean;
  onScrubTs?: (ts: number | null) => void;
}) {
  const uid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const n = chart.points.length;
  const line = chart.kind === 'line';
  const geo = useMemo(() => {
    const { yMin: lo, yMax: hi } = chart;
    const span = hi - lo || 1;
    // Domain fills 30% → 96% of the plot height: the top band is headroom for the pin badges.
    const yPct = (v: number) => 96 - ((v - lo) / span) * 66;
    const xPct = (i: number) => (line ? (n > 1 ? (i / (n - 1)) * 100 : 50) : ((i + 0.5) / n) * 100);
    const pts = chart.points.map((p, i) => [xPct(i) * 10, yPct(p.value) * 10] as const);
    const path = `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}`;
    const bands: Array<[number, number]> = [];
    chart.points.forEach((p, i) => {
      if (!p.shaded) return;
      const last = bands[bands.length - 1];
      if (last && last[1] === i - 1) last[1] = i;
      else bands.push([i, i]);
    });
    const half = line ? (n > 1 ? 50 / (n - 1) : 50) : 50 / n;
    return {
      yPct,
      xPct,
      path,
      area: `${path} L1000,1000 L0,1000Z`,
      bands: bands.map(([a, b]) => ({ x: Math.max(0, xPct(a) - half), w: Math.min(100, xPct(b) + half) - Math.max(0, xPct(a) - half) })),
    };
  }, [chart, line, n]);

  // Two pins close together stack their badges on opposite sides of their dots.
  // On dense spike charts (Velocity), lift the peak callout cleanly ABOVE the bars so it never covers neighbors.
  const pins = useMemo(() => {
    const sorted = [...chart.pins].sort((a, b) => a.index - b.index);
    let prev: { x: number; below: boolean } | null = null;
    return sorted.map((pin) => {
      const p = chart.points[pin.index];
      const x = geo.xPct(pin.index);
      const y = p ? geo.yPct(p.value) : 50;
      let below = line ? y < 46 : false;
      if (line && prev && Math.abs(x - prev.x) < 34 && prev.below === below) below = !below;
      prev = { x, below };
      const anchor = x < 20 ? 'is-start' : x > 80 ? 'is-end' : '';
      return { ...pin, x, y, below, anchor, color: pin.accent ? ACCENT[pin.accent] : accent };
    });
  }, [chart, geo, accent, line]);

  useEffect(() => {
    if (!onScrubTs) return;
    if (hover === null) {
      onScrubTs(null);
      return;
    }
    const pt = chart.points[hover];
    onScrubTs(pt ? chartLabelToTs(pt.label, world, useUtcDay) : null);
  }, [hover, chart.points, useUtcDay, world, onScrubTs]);

  useEffect(() => () => onScrubTs?.(null), [onScrubTs]);
  const pinned = new Set(chart.pins.map((p) => p.index));

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const endScrub = () => {
    touchStart.current = null;
    setHover(null);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.pointerType === 'touch') {
      const start = touchStart.current;
      if (!start || Math.abs(e.clientX - start.x) <= Math.max(12, Math.abs(e.clientY - start.y))) return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    setHover(line ? Math.round(t * (n - 1)) : Math.min(n - 1, Math.floor(t * n)));
  };
  const defaultIdx = chart.pins[0]?.index ?? Math.max(0, n - 1);
  const activeIdx = hover ?? defaultIdx;
  const activePt = chart.points[activeIdx] ?? null;
  const hp = hover !== null ? chart.points[hover] : null;
  const caption = hp && hover !== null && !pinned.has(hover) ? `${hp.label} · ${hp.valueText}` : chart.shadeNote ?? '';
  const pinSummary = chart.pins
    .map((pin) => {
      const pt = chart.points[pin.index];
      return pt ? `${pin.label}: ${pt.label} ${pt.valueText}` : pin.label;
    })
    .join('. ');

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || n < 2) return;
    const step = Math.max(1, Math.round(n / 12));
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setHover((prev) => Math.min(n - 1, (prev ?? defaultIdx) + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setHover((prev) => Math.max(0, (prev ?? defaultIdx) - 1));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      e.stopPropagation();
      setHover((prev) => Math.min(n - 1, (prev ?? defaultIdx) + step));
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      e.stopPropagation();
      setHover((prev) => Math.max(0, (prev ?? defaultIdx) - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      setHover(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      setHover(n - 1);
    }
  };

  return (
    <div className={`wr-visual is-chart is-${chart.kind}`}>
      {pinSummary && <span className="wr-sr">{pinSummary}</span>}
      <div className="wr-chart-body">
        <div className="wr-chart-y" aria-hidden>
          <span className="wr-tab" style={{ top: '30%' }}>
            {chart.yMaxLabel}
          </span>
          <span className="wr-tab" style={{ top: '96%' }}>
            {chart.yMinLabel}
          </span>
        </div>
        <div
          className="wr-chart-plot"
          role={interactive && n > 1 ? 'slider' : undefined}
          tabIndex={interactive && n > 1 ? 0 : undefined}
          aria-label={interactive && n > 1 ? `Inspect chart from ${chart.xStartLabel} to ${chart.xEndLabel}` : undefined}
          aria-valuemin={interactive && n > 1 ? 0 : undefined}
          aria-valuemax={interactive && n > 1 ? n - 1 : undefined}
          aria-valuenow={interactive && n > 1 ? activeIdx : undefined}
          aria-valuetext={interactive && activePt ? `${activePt.label}, ${activePt.valueText}` : undefined}
          onKeyDown={onKeyDown}
          onBlur={() => setHover(null)}
          onPointerDown={(event) => {
            if (interactive && event.isPrimary && event.pointerType === 'touch') {
              touchStart.current = { x: event.clientX, y: event.clientY };
            }
          }}
          onPointerMove={onMove}
          onPointerLeave={endScrub}
          onPointerUp={(event) => { if (event.pointerType === 'touch') endScrub(); }}
          onPointerCancel={endScrub}
        >
          <svg className="wr-chart-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id={`a${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={accent} stopOpacity="0.36" />
                <stop offset="1" stopColor={accent} stopOpacity="0" />
              </linearGradient>
            </defs>
            {geo.bands.map((b, i) => (
              <rect key={i} className="wr-chart-band" x={b.x * 10} y="290" width={b.w * 10} height="670" />
            ))}
          </svg>
          {line ? (
            <svg className="wr-chart-svg wr-chart-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
              <path d={geo.area} fill={`url(#a${uid})`} />
              <path d={geo.path} fill="none" stroke={accent} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          ) : (
            <div className="wr-spikes" aria-hidden>
              {chart.points.map((p, i) => (
                <span
                  key={i}
                  className={`wr-spike${pinned.has(i) ? ' is-pin' : ''}${hover === i ? ' is-hover' : ''}`}
                  style={{ height: `${Math.max(1.5, 100 - geo.yPct(p.value))}%`, '--i': i } as CSSProperties}
                />
              ))}
            </div>
          )}
          {hp && hover !== null && (
            <span className="wr-chart-cursor" style={{ left: `${geo.xPct(hover)}%` }} aria-hidden>
              {line && <i style={{ top: `${geo.yPct(hp.value)}%` }} />}
            </span>
          )}
          {pins.map((p) => (
            <span
              key={`${p.index}-${p.label}`}
              className={`wr-pin${isSummit ? ' is-summit-pin' : ''}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, '--pin': p.color } as CSSProperties}
              aria-hidden
            >
              {isSummit && <i className="wr-summit-beam" />}
              <i className="wr-pin-dot" />
              <b className={`wr-pin-badge wr-tab ${p.below ? 'is-below' : 'is-above'} ${p.anchor}`}>{p.label}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="wr-chart-foot">
        <span className="wr-tab">{chart.xStartLabel}</span>
        <span className={`wr-chart-caption wr-tab${hp ? ' is-hover' : ''}`} aria-live="polite">
          {caption}
        </span>
        <span className="wr-tab">{chart.xEndLabel}</span>
      </div>
    </div>
  );
}

/** Alpenglow: live 12.8 s TowerBFT sweep racing against Alpenglow's 150 ms target sliver. */
function ClockRings({
  card,
  interactive,
  reducedMotion,
  onRaceChange,
}: {
  card: WrappedCard;
  interactive: boolean;
  reducedMotion: boolean;
  onRaceChange?: (running: boolean) => void;
}) {
  const rc = card.ringCompare!;
  const sec = (v: string) => (/ms$/.test(v) ? parseFloat(v.replace('~', '')) / 1000 : parseFloat(v));
  const outerSec = Math.max(0.5, sec(rc.outerValue));
  const innerSec = Math.max(0.05, sec(rc.innerValue));
  const frac = Math.max(0.012, Math.min(1, innerSec / outerSec));
  const [multiplier, ...qualifier] = rc.multiplier.split(' ');
  const ticks = Array.from({ length: 64 }, (_, i) => i);
  const START_BEAT_SEC = 0.42;
  const maxBlocks = Math.max(1, Math.round(outerSec / innerSec));
  const [raceRun, setRaceRun] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'racing' | 'won' | 'done'>(() =>
    !interactive || reducedMotion ? 'done' : 'ready',
  );
  const [tenthText, setTenthText] = useState(() => (interactive && !reducedMotion ? '0.0' : outerSec.toFixed(1)));
  const [liveBlocks, setLiveBlocks] = useState(() => (!interactive || reducedMotion ? maxBlocks : 0));
  const outerRef = useRef<SVGCircleElement>(null);
  const innerRef = useRef<SVGCircleElement>(null);
  const innerGlowRef = useRef<SVGCircleElement>(null);
  const onRaceRef = useRef(onRaceChange);
  onRaceRef.current = onRaceChange;
  const targetSliverPct = Math.max(2.4, frac * 100);

  useEffect(() => {
    if (!interactive || reducedMotion) {
      if (outerRef.current) outerRef.current.style.strokeDashoffset = '0';
      if (innerRef.current) innerRef.current.style.strokeDasharray = `${targetSliverPct.toFixed(2)} 100`;
      if (innerGlowRef.current) innerGlowRef.current.style.strokeDasharray = `${targetSliverPct.toFixed(2)} 100`;
      setPhase('done');
      setTenthText(outerSec.toFixed(1));
      setLiveBlocks(maxBlocks);
      onRaceRef.current?.(false);
      return;
    }
    if (outerRef.current) outerRef.current.style.strokeDashoffset = '100';
    if (innerRef.current) innerRef.current.style.strokeDasharray = '0 100';
    if (innerGlowRef.current) innerGlowRef.current.style.strokeDasharray = '0 100';
    setPhase('ready');
    setTenthText('0.0');
    setLiveBlocks(0);
    onRaceRef.current?.(true);
    let raf = 0;
    let startedRace = false;
    let firedInner = false;
    let lastTenth = -1;
    let lastBlocks = 0;
    let totalElapsed = 0;
    let lastNow = performance.now();
    const step = (now: number) => {
      const dt = document.hidden ? 0 : Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      totalElapsed += dt;
      if (totalElapsed < START_BEAT_SEC) {
        raf = requestAnimationFrame(step);
        return;
      }
      if (!startedRace) {
        startedRace = true;
        setPhase('racing');
      }
      const elapsed = Math.min(outerSec, totalElapsed - START_BEAT_SEC);
      const outerPct = Math.min(100, (elapsed / outerSec) * 100);
      if (outerRef.current) outerRef.current.style.strokeDashoffset = (100 - outerPct).toFixed(2);
      const innerProgress = Math.min(1, elapsed / Math.max(0.12, innerSec));
      const innerLen = (targetSliverPct * innerProgress).toFixed(2);
      if (innerRef.current) innerRef.current.style.strokeDasharray = `${innerLen} 100`;
      if (innerGlowRef.current) innerGlowRef.current.style.strokeDasharray = `${innerLen} 100`;
      const tenth = Math.floor(elapsed * 10);
      if (tenth !== lastTenth) {
        lastTenth = tenth;
        setTenthText((tenth / 10).toFixed(1));
      }
      const blocks = Math.min(maxBlocks, Math.floor(elapsed / innerSec));
      if (blocks !== lastBlocks) {
        lastBlocks = blocks;
        setLiveBlocks(blocks);
      }
      if (!firedInner && elapsed >= innerSec) {
        firedInner = true;
        setPhase('won');
        sound.playAlpenglowPulse();
      }
      if (elapsed < outerSec) {
        raf = requestAnimationFrame(step);
      } else {
        setPhase('done');
        setTenthText(outerSec.toFixed(1));
        setLiveBlocks(maxBlocks);
        onRaceRef.current?.(false);
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      onRaceRef.current?.(false);
    };
  }, [interactive, reducedMotion, outerSec, innerSec, maxBlocks, targetSliverPct, raceRun, card.id]);

  const alpenglowDone = phase === 'won' || phase === 'done';
  const raceFinished = phase === 'done';
  const announcement =
    phase === 'won'
      ? `Alpenglow finished at ${rc.innerValue}; TowerBFT still running to ${rc.outerValue}.`
      : phase === 'done'
        ? `Race complete: ${rc.innerValue} versus ${rc.outerValue}.`
        : '';

  return (
    <div className="wr-visual is-rings">
      <div className="wr-dial">
        <svg viewBox="0 0 120 120" aria-hidden>
          {ticks.map((i) => (
            <line key={i} x1="60" y1="3.5" x2="60" y2={i % 8 === 0 ? 8 : 6} className="wr-dial-tick" transform={`rotate(${(i * 360) / 64} 60 60)`} />
          ))}
          <circle cx="60" cy="60" r="46" className="wr-ring-track" />
          <circle
            ref={outerRef}
            cx="60"
            cy="60"
            r="46"
            className="wr-ring-outer is-live"
            pathLength={100}
            strokeDasharray="100 100"
            style={{ strokeDashoffset: interactive && !reducedMotion ? '100' : '0' }}
            transform="rotate(-90 60 60)"
          />
          <circle cx="60" cy="60" r="32" className={`wr-ring-inner-track${alpenglowDone ? ' is-lit' : ''}${alpenglowDone && !raceFinished ? ' is-beating' : ''}`} />
          <circle
            ref={innerGlowRef}
            cx="60"
            cy="60"
            r="32"
            className="wr-ring-sliver-glow"
            pathLength={100}
            strokeDasharray={interactive && !reducedMotion ? '0 100' : `${targetSliverPct.toFixed(2)} 100`}
            transform="rotate(-90 60 60)"
          />
          <circle
            ref={innerRef}
            cx="60"
            cy="60"
            r="32"
            className="wr-ring-sliver"
            pathLength={100}
            strokeDasharray={interactive && !reducedMotion ? '0 100' : `${targetSliverPct.toFixed(2)} 100`}
            transform="rotate(-90 60 60)"
          />
          {alpenglowDone && <circle key={raceRun} cx="60" cy="28" r="2.8" className="wr-ring-pulse is-fired" />}
        </svg>
        <span className="wr-dial-badge wr-tab"><strong>{multiplier}</strong><small>{qualifier.join(' ')}</small></span>
        {alpenglowDone && (
          <span key={raceRun} className="wr-dial-callout wr-tab">
            {rc.innerValue} target
          </span>
        )}
      </div>
      <div className="wr-ring-side">
        <dl className="wr-ring-legend">
          <div className="is-outer">
            <dt><i className="wr-ring-dot is-outer" aria-hidden />{rc.outerLabel}</dt>
            <dd className="wr-tab">{rc.outerValue}</dd>
          </div>
          <div className={`is-inner${alpenglowDone ? ' is-won' : ''}`}>
            <dt><i className="wr-ring-dot is-inner" aria-hidden />{rc.innerLabel}</dt>
            <dd className="wr-tab">{rc.innerValue}</dd>
          </div>
        </dl>
        {interactive && !reducedMotion && (
          <div className="wr-ring-race-foot">
            <div className="wr-ring-tally wr-tab">
              <div className="wr-ring-tally-head">
                <strong>{liveBlocks}</strong>
                <span>{liveBlocks === 1 ? 'finality cycle' : 'finality cycles'}</span>
              </div>
              <span className="wr-ring-tally-sub">
                {raceFinished
                  ? `${rc.outerValue} TowerBFT vs ${rc.innerValue} Alpenglow`
                  : `TowerBFT ${tenthText}s / ${rc.outerValue}`}
              </span>
            </div>
            <span className="wr-sr" aria-live="polite" aria-atomic="true">
              {announcement}
            </span>
            <button
              type="button"
              className="wr-ring-replay"
              onClick={(e) => {
                e.stopPropagation();
                setRaceRun((n) => n + 1);
              }}
            >
              ↺ {raceFinished ? 'Replay race' : 'Restart'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function FirstSwapDial({ data }: { data: NonNullable<WrappedCard['firstSwapVisual']> }) {
  const time = `${pad2(data.hourUtc)}:${pad2(data.minuteUtc)} UTC`;
  const minuteAngle = data.minuteUtc * 6;
  const hourAngle = (data.hourUtc + data.minuteUtc / 60) * 15;
  return (
    <div className="wr-visual wr-swap-visual">
      <div className="wr-swap-clock" aria-hidden>
        <svg viewBox="0 0 240 240" fill="none">
          <circle cx="120" cy="120" r="115" fill="#142a55" stroke="#9cdfff" strokeWidth="2" />
          <circle cx="120" cy="120" r="87" stroke="#7cafd5" strokeOpacity=".38" />
          {Array.from({ length: 60 }, (_, n) => (
            <path key={n} d={n % 5 === 0 ? 'M120 11v11' : 'M120 11v5'} stroke="#b6e3ff" strokeOpacity={n % 5 === 0 ? 1 : 0.45} transform={`rotate(${n * 6} 120 120)`} />
          ))}
          <path d="M120 124V65" stroke="#f4b942" strokeWidth="5" strokeLinecap="round" transform={`rotate(${hourAngle} 120 120)`} />
          <g transform={`rotate(${minuteAngle} 120 120)`}>
            <path d="M120 128V31" stroke="#9cdfff" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="120" cy="31" r="5" fill="#9cdfff" />
          </g>
          <circle cx="120" cy="120" r="6" fill="#fff4d8" />
        </svg>
        <span className="wr-swap-clock-top">00</span>
        <span className="wr-swap-clock-east">06</span>
        <span className="wr-swap-clock-bottom">12</span>
        <span className="wr-swap-clock-west">18</span>
      </div>
      <div className="wr-visual-caption">
        <strong className="wr-token-chip">{data.symbol}</strong>
        <span>{data.dateLabel} · {time} · {data.valueText}</span>
      </div>
    </div>
  );
}

function PriceLadder({ data }: { data: NonNullable<WrappedCard['ladderVisual']> }) {
  const gradient = useId();
  return (
    <div className="wr-visual wr-ladder-visual">
      <div className="wr-ladder-art">
        <svg viewBox="0 0 400 220" preserveAspectRatio="none" fill="none" aria-hidden>
          <defs>
            <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
              <stop stopColor={GOLD} />
              <stop offset="1" stopColor={TEAL} />
            </linearGradient>
          </defs>
          <path d="M12 178H131L270 57H388V204H12Z" fill="#1c2626" fillOpacity=".74" />
          <path d="M12 178H131L270 57H388" stroke={`url(#${gradient})`} strokeWidth="4" strokeLinejoin="round" />
          <path d="M253 57h17v17" stroke={TEAL} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="131" cy="178" r="6" fill={GOLD} />
          <circle cx="270" cy="57" r="6" fill={TEAL} />
        </svg>
        <div className="wr-ladder-buy"><span>Avg. buy</span><strong>{data.buyPrice}</strong></div>
        <div className="wr-ladder-sell"><span>Avg. sell</span><strong>{data.sellPrice}</strong></div>
      </div>
      <div className="wr-visual-caption">
        <strong className="wr-token-chip">{data.symbol}</strong>
        <span className="wr-ladder-gain">{data.profitText} · {data.roiText}</span>
        <span>Since {data.sinceYear}</span>
      </div>
    </div>
  );
}

function SpamShield({ data }: { data: NonNullable<WrappedCard['shieldVisual']> }) {
  const dots = Math.min(36, data.sendersCount);
  return (
    <div className="wr-visual wr-shield-visual">
      <div className="wr-shield-emblem">
        <svg viewBox="0 0 240 240" fill="none" aria-hidden>
          <circle cx="120" cy="120" r="98" stroke="#68e2b4" strokeWidth="2" />
          <circle cx="120" cy="120" r="85" fill="#082f28" fillOpacity=".82" stroke="#68e2b4" strokeOpacity=".4" />
          <g className="wr-shield-orbit">
            {Array.from({ length: dots }, (_, n) => (
              <circle key={n} cx="120" cy="14" r="3" fill="#b5f6d4" transform={`rotate(${(n * 360) / dots} 120 120)`} />
            ))}
          </g>
          <path d="M120 50 173 68v44c0 37-23 61-53 78-30-17-53-41-53-78V68z" fill="#123e36" stroke="#78ebbb" strokeWidth="3" />
          <path d="M120 51 172 69v43c0 34-23 61-52 77z" fill="#68e2b4" fillOpacity=".12" />
        </svg>
        <div className="wr-shield-number"><strong>{data.blockedCount.toLocaleString('en-US')}</strong><span>Blocked</span></div>
      </div>
      <div className="wr-visual-caption">{data.sendersCount.toLocaleString('en-US')} spam senders</div>
    </div>
  );
}

/** Top tokens by 1-year return: signed bars from one honest zero line, gains teal, losses coral. */
function Podium({ card }: { card: WrappedCard }) {
  const items = (card.podium ?? []).slice(0, 5);
  const maxPos = Math.max(0, ...items.map((t) => t.pct));
  const maxNeg = Math.max(0, ...items.map((t) => -t.pct));
  const span = maxPos + maxNeg || 1;
  const zero = (maxNeg / span) * 100;
  return (
    <div className="wr-visual is-podium" style={{ '--zero': `${zero}%` } as CSSProperties}>
      {items.map((t, i) => {
        const w = (Math.abs(t.pct) / span) * 100;
        const up = t.pct >= 0;
        return (
          <div key={t.symbol} className={`wr-podium-row ${up ? 'is-up' : 'is-down'}`} style={{ '--i': i } as CSSProperties}>
            <span className="wr-podium-rank wr-tab" title={t.name}>{t.symbol.replace(/^\$/, '').slice(0, 2)}</span>
            <span className="wr-podium-sym">{t.symbol}</span>
            <span className="wr-podium-track">
              <span className="wr-podium-zero" />
              <span className="wr-podium-bar" style={up ? { left: `${zero}%`, width: `${Math.max(0.8, w)}%` } : { right: `${100 - zero}%`, width: `${Math.max(0.8, w)}%` }} />
            </span>
            <span className="wr-podium-pct wr-tab">{t.valueText}</span>
          </div>
        );
      })}
    </div>
  );
}

/** The wallet's day: 24 interactive UTC-hour spokes, single keyboard slider, sticky touch tap. */
function SolanaClock({ card, interactive }: { card: WrappedCard; interactive: boolean }) {
  const hours = card.clockHours ?? [];
  const max = Math.max(1, ...hours);
  const peak = hours.reduce((best, v, h) => (v > hours[best] ? h : best), 0);
  const [pinned, setPinned] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const activeHour = hovered ?? pinned ?? peak;
  const activeCount = hours[activeHour] ?? 0;
  const r0 = 18;
  const len = 26;
  const nightR = r0 + len + 2;
  const arcPoint = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(60 + Math.cos(a) * nightR).toFixed(2)},${(60 + Math.sin(a) * nightR).toFixed(2)}`;
  };
  return (
    <div className="wr-visual is-clock">
      <div
        className="wr-clock"
        role={interactive ? 'slider' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? 'Inspect UTC hour activity' : undefined}
        aria-valuemin={interactive ? 0 : undefined}
        aria-valuemax={interactive ? 23 : undefined}
        aria-valuenow={interactive ? activeHour : undefined}
        aria-valuetext={interactive ? `${pad2(activeHour)}:00 UTC, ${activeCount} ${activeCount === 1 ? 'move' : 'moves'}` : undefined}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setHovered(null);
        }}
        onKeyDown={(e) => {
          if (!interactive) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            const next = (activeHour + 1) % 24;
            setHovered(null);
            setPinned(next);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            const prev = (activeHour + 23) % 24;
            setHovered(null);
            setPinned(prev);
          } else if (e.key === 'Home') {
            e.preventDefault();
            setHovered(null);
            setPinned(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            setHovered(null);
            setPinned(23);
          }
        }}
      >
        <svg viewBox="0 0 120 120" aria-hidden>
          <circle cx="60" cy="60" r={nightR} className="wr-clock-face" />
          <path
            d={`M60,60 L${arcPoint(315)} A${nightR},${nightR} 0 0 1 ${arcPoint(90)} Z`}
            className="wr-clock-night"
          />
          <circle cx="60" cy="60" r={r0 - 3} className="wr-clock-core" />
          {hours.map((v, h) => {
            const a = ((h * 15 - 90) * Math.PI) / 180;
            const r1 = r0 + Math.max(1.8, (v / max) * len);
            const isActive = h === activeHour && (hovered !== null || pinned !== null);
            return (
              <g
                key={h}
                className={interactive ? 'wr-clock-hit' : undefined}
                onPointerEnter={(e) => {
                  if (interactive && e.pointerType === 'mouse') setHovered(h);
                }}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  setHovered(null);
                  setPinned((prev) => (prev === h ? null : h));
                }}
              >
                <line
                  x1={(60 + Math.cos(a) * (r0 - 2)).toFixed(2)}
                  y1={(60 + Math.sin(a) * (r0 - 2)).toFixed(2)}
                  x2={(60 + Math.cos(a) * (r0 + len + 2)).toFixed(2)}
                  y2={(60 + Math.sin(a) * (r0 + len + 2)).toFixed(2)}
                  stroke="transparent"
                  strokeWidth="8"
                />
                <line
                  className={`wr-clock-spoke${h === peak ? ' is-peak' : ''}${isActive ? ' is-active' : ''}${v === 0 ? ' is-zero' : ''}`}
                  x1={(60 + Math.cos(a) * r0).toFixed(2)}
                  y1={(60 + Math.sin(a) * r0).toFixed(2)}
                  x2={(60 + Math.cos(a) * r1).toFixed(2)}
                  y2={(60 + Math.sin(a) * r1).toFixed(2)}
                  style={{ '--i': h } as CSSProperties}
                />
              </g>
            );
          })}
          <circle cx="60" cy="60" r="2.4" fill={GOLD} />
        </svg>
        {peak !== 0 && <span className="wr-clock-label is-top wr-tab">00:00</span>}
        {peak !== 6 && <span className="wr-clock-label is-right wr-tab">06:00</span>}
        {peak !== 12 && <span className="wr-clock-label is-bottom wr-tab">12:00</span>}
        {peak !== 18 && <span className="wr-clock-label is-left wr-tab">18:00</span>}
      </div>
      {interactive && (
        <span className="wr-clock-readout wr-tab" aria-live="polite">
          {hovered === null && pinned === null ? 'Peak · ' : ''}{pad2(activeHour)}:00 UTC · {activeCount.toLocaleString('en-US')} {activeCount === 1 ? 'move' : 'moves'}
        </span>
      )}
    </div>
  );
}

function EngineGlyph() {
  // A flat turbine: hub, eight blades, outer housing.
  return (
    <svg viewBox="0 0 40 40" className="wr-engine-glyph" aria-hidden>
      <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d="M20 20 L20 6 A14 14 0 0 1 28 9 Z" fill="currentColor" opacity={0.35 + (i % 2) * 0.35} transform={`rotate(${i * 45} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="4.5" fill="currentColor" />
    </svg>
  );
}

/** Solana 1.0: the two production clients side by side, the card's stats as readiness pills. */
function DualClient({ card }: { card: WrappedCard }) {
  const engines = (card.bars ?? []).slice(0, 2);
  return (
    <div className="wr-visual is-dual">
      <div className="wr-dual-row">
        {engines.map((b, i) => {
          const [name, lang] = b.label.split(' · ');
          return (
            <div key={b.label} className={`wr-engine is-${i ? 'b' : 'a'}`} style={{ '--i': i } as CSSProperties}>
              <EngineGlyph />
              <strong>{name}</strong>
              <span className="wr-engine-sub">
                {lang ? `${lang} · ` : ''}
                {b.valueText}
              </span>
              <span className="wr-engine-ready">Production</span>
            </div>
          );
        })}
      </div>
      {card.stats.length > 0 && (
        <div className="wr-dual-pills">
          {card.stats.map((s) => (
            <span key={s.label} className="wr-tab">
              {s.label} <b>{s.value}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function CardVisual({ card, world, seed, reducedMotion, interactive, sweep, onRaceChange, onScrubTs }: {
  card: WrappedCard;
  world: WorldData;
  seed: string;
  reducedMotion: boolean;
  interactive: boolean;
  sweep: boolean;
  onRaceChange?: (running: boolean) => void;
  onScrubTs?: (ts: number | null) => void;
}) {
  const bright = card.palette?.[0] ?? ACCENT[card.accent];
  if (card.firstSwapVisual) return <FirstSwapDial data={card.firstSwapVisual} />;
  if (card.ladderVisual) return <PriceLadder data={card.ladderVisual} />;
  if (card.shieldVisual) return <SpamShield data={card.shieldVisual} />;
  if (card.ringCompare) return <ClockRings card={card} interactive={interactive} reducedMotion={reducedMotion} onRaceChange={onRaceChange} />;
  if (card.podium?.length) return <Podium card={card} />;
  if (card.visualKind === 'solana-clock' && card.clockHours?.length === 24) return <SolanaClock card={card} interactive={interactive} />;
  if (card.visualKind === 'dual-client' && (card.bars?.length ?? 0) >= 2) return <DualClient card={card} />;
  if (card.chart) {
    const useUtcDay =
      (card.id === 'dex-velocity' && card.source.includes('DeFiLlama')) ||
      card.id === 'stablecoin-rails' ||
      card.id === 'wall-street';
    return (
      <WrappedMomentChart
        chart={card.chart}
        accent={bright}
        interactive={interactive}
        world={world}
        isSummit={card.id === 'summit' || card.id === 'stablecoin-rails'}
        useUtcDay={useUtcDay}
        onScrubTs={onScrubTs}
      />
    );
  }
  if (card.split) {
    const side = (s: NonNullable<WrappedCard['split']>['left']) => (
      <div className={`wr-split-side is-${s.tone ?? 'default'}`}>
        <span className="wr-split-label">{s.label}</span>
        <strong className="wr-tab" style={{ fontSize: `max(12px, ${Math.min(9, 40 / Math.max(1, s.value.length * 0.6)).toFixed(2)}cqw)` }}>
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
              <span style={{ width: `${Math.max(2, b.pct)}%` }} className={i === 0 ? 'is-lead' : ''} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (card.rarity !== 'holo') return null;
  return (
    <div className="wr-visual is-terrain">
      <MiniTerrain world={world} days={card.terrainDays ?? WRAPPED_YEAR_DAYS} sinceDate={card.highlightSinceDate} />
      {card.creature && <CardCreature name={card.creature} seed={seed} reducedMotion={reducedMotion} />}
      <div className={`wr-card-foil${reducedMotion ? ' is-static' : ''}`} aria-hidden />
      {!reducedMotion && <div className="wr-card-lattice" aria-hidden />}
      {sweep && <div className="wr-holo-autosweep" aria-hidden><i /><i /></div>}
    </div>
  );
}

/** The flat-vector card back: obsidian collector slab with provenance header, compass-star emblem, and data ledger. */
function CardBack({ holo, card, deck }: { holo: boolean; card?: WrappedCard; deck?: WrappedDeck }) {
  const uid = useId().replace(/:/g, '');
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  const serial = card?.serial ?? 'SOL-2026';
  const stamp = deck?.packStamp ?? 'EDITION 2026';
  const windowLabel = deck?.windowLabel ?? 'LAST 12 MONTHS';
  const source = card?.source ?? 'CoinGecko Pro · DeFiLlama';
  const count = deck?.cards.length ?? 9;
  const backLabel = `${stamp}. ${serial}. Origins, ${count} verified moments. ${windowLabel}. Sources: ${source}.`;
  return (
    <div className={`wr-card-back${holo ? ' is-holo' : ''}`} aria-hidden={!holo || undefined}>
      <svg
        viewBox="0 0 280 340"
        preserveAspectRatio="xMidYMid meet"
        role={holo ? 'img' : undefined}
        aria-label={holo ? backLabel : undefined}
        aria-hidden={holo ? undefined : true}
      >
        <defs>
          <pattern id={`l${uid}`} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45 140 170)">
            <path d="M0 0H18M0 0V18" stroke="#f4f1ea" strokeOpacity="0.05" strokeWidth="1" fill="none" />
          </pattern>
        </defs>
        <rect x="16" y="16" width="248" height="308" rx="8" fill={`url(#l${uid})`} />
        <rect x="9.5" y="9.5" width="261" height="321" rx="12" fill="none" stroke="#f4f1ea" strokeOpacity="0.3" />
        <rect x="16" y="16" width="248" height="308" rx="8" fill="none" style={{ stroke: 'var(--accent)' }} strokeOpacity="0.55" strokeWidth="0.9" />
        {[
          [16, 16],
          [264, 16],
          [16, 324],
          [264, 324],
          [140, 16],
          [140, 324],
        ].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y - 4.5} L${x + 4.5} ${y} L${x} ${y + 4.5} L${x - 4.5} ${y}Z`} style={{ fill: 'var(--accent)' }} />
        ))}
        {holo && (
          <>
            <text x="140" y="38" textAnchor="middle" fill={GOLD} fontSize="8.5" fontWeight="700" letterSpacing="1.6">
              {stamp.toUpperCase()}
            </text>
            <text x="140" y="52" textAnchor="middle" fill="#f4f1ea" fillOpacity="0.82" fontSize="8" fontWeight="600" letterSpacing="1.1">
              {serial}
            </text>
          </>
        )}
        <circle cx="140" cy="146" r="64" style={{ fill: 'var(--accent)' }} opacity="0.08" />
        <circle cx="140" cy="146" r="54" fill="none" style={{ stroke: 'var(--accent)' }} strokeOpacity="0.55" strokeWidth="1" />
        {ticks.map((a) => (
          <line
            key={a}
            x1="140"
            y1={a % 90 === 0 ? 88 : 92}
            x2="140"
            y2="97"
            stroke="#f4f1ea"
            strokeOpacity={a % 90 === 0 ? 0.72 : 0.28}
            strokeWidth="1"
            transform={`rotate(${a} 140 146)`}
          />
        ))}
        <path
          d="M140 72 L148 138 L214 146 L148 154 L140 220 L132 154 L66 146 L132 138Z"
          style={{ fill: 'var(--accent)', stroke: 'var(--accent)' }}
          fillOpacity="0.14"
          strokeOpacity="0.6"
          strokeWidth="0.9"
        />
        <circle cx="140" cy="146" r="28" style={{ fill: 'var(--p3)' }} stroke={GOLD} strokeWidth="1.4" />
        <svg x="118" y="132" width="44" height="28" viewBox="31 -54 53 35">
          <ArtSprite name="mark" />
        </svg>
        <text x="140" y="246" textAnchor="middle" className="wr-back-word" fill="#f4f1ea">
          ORIGINS
        </text>
        <text x="140" y="263" textAnchor="middle" className="wr-back-sub" style={{ fill: 'var(--accent)' }}>
          {holo ? `${count} VERIFIED MOMENTS` : 'SOLANA WRAPPED'}
        </text>
        {holo && (
          <>
            <line x1="52" y1="276" x2="228" y2="276" stroke="#f4f1ea" strokeOpacity="0.16" strokeWidth="0.8" />
            <text x="140" y="292" textAnchor="middle" fill="#f4f1ea" fillOpacity="0.86" fontSize="8.5" fontWeight="600" letterSpacing="0.4">
              {windowLabel}
            </text>
            <text x="140" y="307" textAnchor="middle" fill="#f4f1ea" fillOpacity="0.58" fontSize="7.5" fontWeight="500">
              {source}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

/**
 * How a card arrives: 'enter' flips the moments in from their backs, 'suspense' holds the Holo face-down,
 * 'boss' is the Holo's cinematic flip, 'none' renders face-up and still (spread, reduced motion).
 */
type FlipMode = 'none' | 'enter' | 'suspense' | 'boss';

function CardTitle({
  text,
  kinetic,
  breakSentences = false,
  breakColon = false,
}: {
  text: string;
  kinetic: boolean;
  breakSentences?: boolean;
  breakColon?: boolean;
}) {
  const sentences = breakSentences && text.includes('. ') ? text.split(/(?<=\.)\s+/) : null;
  if (sentences && sentences.length === 2) {
    return (
      <h3 className="wr-card-title is-sentences" aria-label={text}>
        <span>{sentences[0]}</span>
        <span>{sentences[1]}</span>
      </h3>
    );
  }
  const colonParts = breakColon && text.includes(': ') ? text.split(/(?<=:)\s+/) : null;
  if (colonParts && colonParts.length === 2) {
    return (
      <h3 className="wr-card-title is-sentences is-colon" aria-label={text}>
        <span className="wr-title-lead">{colonParts[0]}</span>
        <span>{colonParts[1]}</span>
      </h3>
    );
  }
  if (!kinetic) return <h3 className="wr-card-title">{text}</h3>;
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <h3 className="wr-card-title is-words" aria-label={text}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`} aria-hidden style={{ '--w': i } as CSSProperties}>
          {w}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </h3>
  );
}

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
  mini = false,
  onActivate,
  onRaceChange,
  onScrubTs,
  flippedBack = false,
  label,
  className = '',
}: {
  card: WrappedCard;
  deck: WrappedDeck;
  world: WorldData;
  reducedMotion: boolean;
  tilt: boolean;
  flip?: FlipMode;
  /** Run the data animations (count-up, slam, words, bars, draws, stats) starting `kineticDelay` ms in. */
  kinetic?: boolean;
  kineticDelay?: number;
  interactive?: boolean;
  /** Binder miniature: short serial, fine print hidden. */
  mini?: boolean;
  onActivate?: () => void;
  onRaceChange?: (running: boolean) => void;
  onScrubTs?: (ts: number | null) => void;
  /** Interactive inspection of the embossed Holo card back after reveal. */
  flippedBack?: boolean;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const holo = card.rarity === 'holo';
  const canTilt = tilt && !reducedMotion;
  const palette: CardPalette = card.palette ?? [ACCENT[card.accent], '#f4f1ea', '#1a1633'];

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

  const run = kinetic && !reducedMotion;
  // A holo whose title is its hero value names the edition instead of saying it twice.
  const title = card.title === card.heroValue ? deck.packEdition : card.title;
  const isWalletSpeciesHolo = holo && !mini && deck.kind === 'wallet' && card.title !== card.heroValue;
  const dual = card.visualKind === 'dual-client' && (card.bars?.length ?? 0) >= 2;
  const visualHasHero = !mini && !!(card.ringCompare || card.firstSwapVisual || card.ladderVisual || card.shieldVisual || card.podium?.length);
  const stats = !mini && (card.ladderVisual || card.shieldVisual) ? [] : card.stats.filter((stat) => mini || !card.ringCompare || stat.label !== 'Before');
  const titleNode = <CardTitle text={title} kinetic={run} breakSentences={holo && !mini} breakColon={!mini && card.id === 'impact'} />;
  const isSummitHero = !mini && !holo && (card.id === 'summit' || card.id === 'stablecoin-rails');
  const isImpactSplit = !mini && !holo && card.id === 'impact';
  const isVelocityStage = !mini && !holo && card.id === 'dex-velocity';
  const chartFirst = !mini && card.layout === 'chart-first' && !isSummitHero && !isImpactSplit;
  const heroFirst = !mini && card.layout === 'giant-number' && !isVelocityStage;
  const visual = <CardVisual card={card} world={world} seed={deck.packStamp} reducedMotion={reducedMotion} interactive={interactive} sweep={run} onRaceChange={onRaceChange} onScrubTs={onScrubTs} />;
  const hero = (!visualHasHero || card.newsTag) && (
    <div className="wr-card-hero">
      {!visualHasHero && <HeroValue card={card} run={run} delayMs={kineticDelay} mini={mini} />}
      {!visualHasHero && card.heroSub && <span className="wr-hero-sub">{card.heroSub}</span>}
      {card.newsTag && (
        <span className="wr-news">
          <i aria-hidden />
          {card.newsTag}
        </span>
      )}
    </div>
  );
  const statsAndSource = (
    <>
      {card.callbackLine && !mini && <span className="wr-callback">{card.callbackLine}</span>}
      {card.note && <p className="wr-card-note">{card.note}</p>}
      {holo && card.traits && card.traits.length > 0 && (
        <div className="wr-traits">
          {card.traits.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}
      {!dual && stats.length > 0 && (
        <dl className={`wr-card-stats${holo ? ' is-grid' : ''}`}>
          {stats.map((s, i) => (
            <div key={s.label} className={`is-${s.tone ?? 'default'}`} style={{ '--i': i } as CSSProperties}>
              <dt>{s.label}</dt>
              <dd className="wr-tab">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="wr-card-source">{card.source}</p>
    </>
  );
  return (
    <div
      ref={ref}
      data-card={card.id}
      className={`wr-card is-${card.rarity}${card.layout ? ` layout-${card.layout}` : ''}${isSummitHero ? ' is-summit-hero' : ''}${isImpactSplit ? ' is-impact-split' : ''}${isVelocityStage ? ' is-velocity-stage' : ''}${flip !== 'none' ? ` is-flip-${flip}` : ''}${flippedBack ? ' is-inspected-back' : ''}${run ? ' is-kinetic' : ''}${mini ? ' is-mini' : ''}${onActivate ? ' is-clickable' : ''} ${className}`}
      style={{ ...paletteVars(palette), '--kd': `${kineticDelay}ms` } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onActivate}
      role={onActivate ? 'button' : undefined}
      aria-label={label}
      aria-hidden={className.includes('is-ghost') || undefined}
    >
      <div className="wr-card-tilt">
        <div className="wr-card-spin">
          <div className="wr-card-front">
            <div className="wr-card-face">
              {(holo || mini) && <div className="wr-card-head">
                <span className="wr-card-serial">
                  {!mini && <img src={markUrl} alt="" />}
                  <span className="wr-tab">{mini ? `${pad2(card.index)}/${pad2(card.total)}` : card.serial}</span>
                </span>
                <span className={`wr-rarity is-${card.rarity}`}>{card.rarityLabel}</span>
              </div>}
              {card.kicker && holo && !mini && (
                <p className="wr-card-kicker wr-tab">
                  {isWalletSpeciesHolo ? `${card.kicker} · ${title.toUpperCase()} ARCHETYPE` : card.kicker}
                </p>
              )}
              {isSummitHero ? (
                <div className="wr-summit-panorama">
                  <div className="wr-summit-chart">{visual}</div>
                  {titleNode}
                  <div className="wr-summit-shelf">
                    <div className="wr-summit-main">
                      <div className="wr-card-hero">
                        <HeroValue card={card} run={run} delayMs={kineticDelay} mini={mini} />
                        {card.heroSub && <span className="wr-hero-sub">{card.heroSub}</span>}
                      </div>
                    </div>
                    <div className="wr-summit-aside">
                      {card.newsTag && (
                        <span className="wr-news">
                          <i aria-hidden />
                          {card.newsTag}
                        </span>
                      )}
                      {statsAndSource}
                    </div>
                  </div>
                </div>
              ) : isImpactSplit ? (
                <div className="wr-impact-grid">
                  <div className="wr-impact-copy">
                    {titleNode}
                    {hero}
                    <div className="wr-slide-detail">{statsAndSource}</div>
                  </div>
                  <div className="wr-impact-chart">{visual}</div>
                </div>
              ) : isVelocityStage ? (
                <div className="wr-velocity-layout">
                  <div className="wr-velocity-banner">
                    {titleNode}
                    <HeroValue card={card} run={run} delayMs={kineticDelay} mini={mini} />
                    <div className="wr-velocity-strip">
                      {card.heroSub && <span className="wr-velocity-pill">{card.heroSub}</span>}
                      {stats.map((s) => (
                        <span key={s.label} className="wr-velocity-pill">
                          <em>{s.label}</em> <strong className="wr-tab">{s.value}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="wr-velocity-chart">{visual}</div>
                  <p className="wr-card-source wr-velocity-source">{card.source}</p>
                </div>
              ) : (
                <>
                  {heroFirst && <div className="wr-slide-copy">{titleNode}{hero}</div>}
                  {!chartFirst && !heroFirst && !isWalletSpeciesHolo && titleNode}
                  {visual}
                  <div className="wr-slide-detail">
                    {chartFirst && titleNode}
                    {!heroFirst && hero}
                    {statsAndSource}
                  </div>
                </>
              )}
            </div>
          </div>
          {(flip !== 'none' || holo) && <CardBack holo={holo} card={card} deck={deck} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Share
// ---------------------------------------------------------------------------

type ShareNote = null | { ok: boolean; text: string };

async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back for browsers that deny the Clipboard API.
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.style.cssText = 'position: fixed; opacity: 0';
  const focused = document.activeElement;
  document.body.appendChild(field);
  try {
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

function useShareActions(
  deck: WrappedDeck,
  world: WorldData,
  active: boolean,
  shareInFlightRef: RefObject<boolean>,
  privacy?: CollectorPrivacy,
  card?: WrappedCard,
  onSharing?: (sharing: boolean) => void,
) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<ShareNote>(null);
  const noteTimer = useRef(0);
  const safeDeck = useMemo(() => sanitizeDeckForExport(deck, privacy), [deck, privacy]);
  const safeCard = useMemo(
    () => (card ? safeDeck.cards.find((c) => c.id === card.id) ?? card : undefined),
    [safeDeck, card],
  );
  /** The 9:16 story PNG, rendered ahead of time on share-sheet devices so the tap still counts as a gesture. */
  const story = useRef<Promise<Blob> | null>(null);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const canShareFiles = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches || typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
    try {
      return navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' })] });
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    story.current = null;
    if (!active || !canShareFiles) return;
    const p = renderCollectorCardBlob(deck, world, '9:16', card, { privacy });
    p.catch(() => undefined);
    story.current = p;
  }, [active, canShareFiles, card, deck, world, privacy]);

  const flash = (n: ShareNote) => {
    setNote(n);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2400);
  };

  const share = async () => {
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    setBusy(true);
    setNote(null);
    onSharing?.(true);
    const snapPrivacy = privacy ? { ...privacy } : undefined;
    const url = shareUrl(deck, card, snapPrivacy);
    const text = safeCard
      ? [safeCard.title, safeCard.title.includes(safeCard.heroValue) ? '' : safeCard.heroValue, safeCard.heroSub].filter(Boolean).join(' ')
      : safeDeck.shareText;
    try {
      if (typeof navigator.share === 'function' && canShareFiles) {
        try {
          const files = [
            new File([await (story.current ?? renderCollectorCardBlob(deck, world, '9:16', card, { privacy: snapPrivacy }))],
              collectorCardFileName(deck, '9:16', card, snapPrivacy), { type: 'image/png' }),
          ];
          await navigator.share({ files, title: safeDeck.packTitle, text, url });
          flash({ ok: true, text: 'Shared!' });
          return;
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return;
        }
      }
      const copying = copyShareText(url);
      const ratio = window.matchMedia('(pointer: coarse)').matches ? '9:16' : '4:5';
      const [saved, copied] = await Promise.allSettled([downloadCollectorCard(deck, world, ratio, card, { privacy: snapPrivacy }), copying]);
      const didCopy = copied.status === 'fulfilled' && copied.value;
      flash(saved.status === 'fulfilled'
        ? { ok: true, text: didCopy ? 'Saved PNG & copied link!' : 'Saved PNG!' }
        : didCopy ? { ok: true, text: 'Copied link!' } : { ok: false, text: 'Could not share the card.' });
    } finally {
      shareInFlightRef.current = false;
      setBusy(false);
      onSharing?.(false);
    }
  };

  const save = async (ratio: '4:5' | '9:16') => {
    if (busy) return;
    setBusy(true);
    const snapPrivacy = privacy ? { ...privacy } : undefined;
    try {
      await downloadCollectorCard(deck, world, ratio, card, { privacy: snapPrivacy });
      flash({ ok: true, text: `Saved ${ratio} PNG!` });
    } catch (err) {
      flash({ ok: false, text: err instanceof Error ? err.message : 'Could not save the PNG.' });
    } finally {
      setBusy(false);
    }
  };

  const postX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(safeDeck.shareText)}&url=${encodeURIComponent(shareUrl(deck, undefined, privacy))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return { busy, note, share, save, postX };
}

// ---------------------------------------------------------------------------
// Stage 2 · The reveal
// ---------------------------------------------------------------------------

/** Spotify-style story strip: one hairline per card, visited ones filled, the current one in its tone. */
function StoryBars({ deck, index, maxSeen, onGo, timed, paused }: {
  deck: WrappedDeck;
  index: number;
  maxSeen: number;
  onGo: (i: number) => void;
  timed: boolean;
  paused: boolean;
}) {
  return (
    <nav className="wr-story-bars" aria-label="Cards in this pack">
      {deck.cards.map((c, i) => (
        <button
          key={c.id}
          type="button"
          className={`wr-story-bar${i === index ? ' is-on' : i <= maxSeen ? ' is-seen' : ''}`}
          style={{ '--accent': c.palette?.[0] ?? ACCENT[c.accent] } as CSSProperties}
          onClick={() => onGo(i)}
          disabled={i > maxSeen}
          aria-label={`Card ${pad2(i + 1)}: ${c.title}`}
          aria-current={i === index ? 'step' : undefined}
        >
          {i === index && timed && (
            <span className="wr-story-fill" style={{ animationDuration: `${STORY_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }} onAnimationEnd={() => onGo(index + 1)} />
          )}
        </button>
      ))}
    </nav>
  );
}

function Count({ index, total }: { index: number; total: number }) {
  return (
    <span className="wr-tab wr-count" aria-hidden>
      {pad2(index + 1)} / {pad2(total)}
    </span>
  );
}

// The Holo's apex burst: 16 flat stars thrown out behind the card as its face turns forward.
const BURST = Array.from({ length: 16 }, (_, i) => ({
  angle: i * 22.5 + ((i * 29) % 11) - 5,
  dist: 0.56 + ((i * 17) % 9) / 22,
  size: 8 + ((i * 7) % 8),
  color: [GOLD, '#f4f1ea', TEAL, '#6ea8fe'][i % 4],
  shape: i % 2 ? 'star' : 'diamond',
}));

function MomentShare({ card, deck, world, privacy, shareInFlightRef, onSharing }: {
  card: WrappedCard;
  deck: WrappedDeck;
  world: WorldData;
  privacy: CollectorPrivacy;
  shareInFlightRef: RefObject<boolean>;
  onSharing: (sharing: boolean) => void;
}) {
  const { note, busy, share } = useShareActions(deck, world, true, shareInFlightRef, privacy, card, onSharing);
  return (
    <div className="wr-moment-share">
      <span role="status">{note?.text}</span>
      <button type="button" className="wr-icon-step" aria-label="Share this moment" onClick={() => void share()} disabled={busy}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2" />
        </svg>
      </button>
    </div>
  );
}

type BossPhase = null | 'suspense' | 'flip' | 'done';

function RevealStage({
  deck,
  shareInFlightRef,
  world,
  privacy,
  index,
  maxSeen,
  holoRevealed,
  onHoloRevealed,
  onFinaleApex,
  desktop,
  reducedMotion,
  onGo,
  ledgerOpen,
  studioOpen,
  onOpenStudio,
  onSpread,
  onRipAgain,
  onWalletPack,
  onShorts,
  onLedger,
  onScrubTs,
  onCelebrate,
}: {
  deck: WrappedDeck;
  shareInFlightRef: RefObject<boolean>;
  world: WorldData;
  privacy: CollectorPrivacy;
  index: number;
  maxSeen: number;
  holoRevealed: boolean;
  onHoloRevealed: () => void;
  onFinaleApex: () => void;
  desktop: boolean;
  reducedMotion: boolean;
  onGo: (i: number) => void;
  ledgerOpen: boolean;
  studioOpen: boolean;
  onOpenStudio: () => void;
  onSpread: () => void;
  onRipAgain: () => void;
  onWalletPack: () => void;
  onShorts: () => void;
  onLedger?: () => void;
  onScrubTs?: (ts: number | null) => void;
  onCelebrate?: () => void;
}) {
  const total = deck.cards.length;
  const card = deck.cards[index];
  const finale = index === total - 1;
  const share = useShareActions(deck, world, finale, shareInFlightRef, privacy);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [chartHover, setChartHover] = useState(false);
  const [raceActive, setRaceActive] = useState(false);
  const [flippedBack, setFlippedBack] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [moreOpen, setMoreOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreId = useId();
  const press = useRef<{ id: number; at: number; x: number; y: number; moved: boolean } | null>(null);
  const ignoreTap = useRef(false);
  const touchTap = useRef(false);
  const timed = !finale && !reducedMotion;
  const storyPaused = paused || held || chartHover || raceActive || keyboardFocus || sharing || moreOpen || ledgerOpen || studioOpen || hidden;

  useEffect(() => {
    const syncVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    setChartHover(false);
    if (!card.ringCompare) setRaceActive(false);
    if (!finale) {
      setMoreOpen(false);
      setFlippedBack(false);
    }
    onScrubTs?.(null);
  }, [card.id, card.ringCompare, finale, onScrubTs]);

  useEffect(() => {
    if (!moreOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setMoreOpen(false);
    };
    window.addEventListener('pointerdown', dismissOutside);
    return () => window.removeEventListener('pointerdown', dismissOutside);
  }, [moreOpen]);

  useEffect(() => {
    const release = (event: PointerEvent) => {
      const start = press.current;
      if (!start || start.id !== event.pointerId) return;
      press.current = null;
      ignoreTap.current = event.type === 'pointercancel' || start.moved || performance.now() - start.at > 280
        || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12;
      setHeld(false);
    };
    const blur = () => {
      press.current = null;
      setHeld(false);
      setChartHover(false);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', blur);
    };
  }, []);
  const bright = card.palette?.[0] ?? ACCENT[card.accent];

  // The boss pull: the first arrival at the Holo in a pack waits face-down, then flips.
  const [boss, setBoss] = useState<BossPhase>(null);
  const onFinaleApexRef = useRef(onFinaleApex);
  onFinaleApexRef.current = onFinaleApex;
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
      onFinaleApexRef.current();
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
      const apex = window.setTimeout(() => {
        onFinaleApexRef.current();
        sound.playHoloReveal();
      }, BOSS_APEX_MS);
      const end = window.setTimeout(() => setBoss('done'), BOSS_END_MS);
      return () => {
        window.clearTimeout(apex);
        window.clearTimeout(end);
      };
    }
    if (boss === null) setBurst(false);
    return undefined;
  }, [boss, flipNow]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && moreOpen) {
        setMoreOpen(false);
        moreButton.current?.focus();
        return;
      }
      if (moreOpen || ledgerOpen || studioOpen || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const freeTarget = !isControlTarget(event.target);
      const advance = event.key === 'ArrowRight' || (event.key === ' ' && freeTarget);
      if (advance || (boss === 'suspense' && event.key === 'Enter' && freeTarget)) {
        event.preventDefault();
        if (boss === 'suspense') flipNow();
        else onGo(index + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onGo(index - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [boss, flipNow, index, ledgerOpen, studioOpen, moreOpen, onGo]);

  const flip: FlipMode = !finale || reducedMotion || boss === 'done' ? 'none' : boss === 'suspense' ? 'suspense' : boss ? 'boss' : 'enter';
  const kineticDelay = boss ? BOSS_APEX_MS : finale ? ENTER_FACE_MS : 0;
  const kinetic = !reducedMotion && boss !== 'suspense';
  const railWaiting = boss === 'suspense' || boss === 'flip';
  const nextIsHolo = index === total - 2;
  // Ring pulses fire as a moment lands face-up, and at the Holo's apex.
  const ringKey = boss === 'suspense' ? '' : `${card.id}-${boss === 'flip' || boss === 'done' ? 'boss' : 'card'}`;

  return (
    <section
      className={`wr-reveal${finale ? ' is-finale' : ' is-moment'}${desktop ? ' is-desktop' : ''}`}
      aria-label={`${deck.packTitle}, card ${index + 1} of ${total}`}
      onFocusCapture={(event) => setKeyboardFocus(event.target.matches(':focus-visible'))}
      onBlurCapture={(event) => {
        const section = event.currentTarget;
        queueMicrotask(() => {
          const focused = document.activeElement;
          setKeyboardFocus(!!focused && section.contains(focused) && focused.matches(':focus-visible'));
        });
      }}
      onPointerDown={(event) => {
        if (finale || !event.isPrimary || event.button !== 0) return;
        ignoreTap.current = false;
        touchTap.current = event.pointerType === 'touch';
        press.current = { id: event.pointerId, at: performance.now(), x: event.clientX, y: event.clientY, moved: false };
        setHeld(true);
      }}
      onPointerMoveCapture={(event) => {
        const start = press.current;
        if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) {
          start.moved = true;
        }
      }}
      onPointerOver={(event) => {
        if (event.pointerType === 'mouse' && event.target instanceof Element) {
          setChartHover(!!event.target.closest('.wr-visual.is-chart, .wr-visual.is-rhythm'));
        }
      }}
      onPointerLeave={() => setChartHover(false)}
      onClick={(event) => {
        if (finale || !event.detail || ignoreTap.current || window.getSelection()?.toString()) return;
        const stage = event.currentTarget.getBoundingClientRect();
        const position = (event.clientX - stage.left) / stage.width;
        const chartEdge = touchTap.current && (position <= 0.25 || position >= 0.75);
        if (isControlTarget(event.target, chartEdge)) return;
        onGo(index + (position <= 0.25 ? -1 : 1));
      }}
    >
      <div className="wr-story-header">
        <StoryBars deck={deck} index={index} maxSeen={maxSeen} onGo={onGo} timed={timed} paused={storyPaused} />
        {!finale ? (
          <>
            {timed && (
              <button type="button" className="wr-icon-step" onClick={() => setPaused((value) => !value)} aria-label="Pause story" aria-pressed={paused}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
                  {paused ? <path d="M8 5l12 7-12 7z" /> : <path d="M7 5h3v14H7zm7 0h3v14h-3z" />}
                </svg>
              </button>
            )}
            <MomentShare key={card.id} card={card} deck={deck} world={world} privacy={privacy} shareInFlightRef={shareInFlightRef} onSharing={setSharing} />
          </>
        ) : (
          <span className="wr-story-spacer" aria-hidden />
        )}
      </div>
      <div className="wr-reveal-body">
        <div className="wr-deck">
          {finale && !reducedMotion && (
            <CosmicPortal className={`wr-holo-orbitals${!railWaiting ? ' is-unlocked' : ''}`} />
          )}
          {finale && !railWaiting && <div className="wr-finale-prism" aria-hidden />}
          {!reducedMotion && ringKey && <ConcentricRings key={ringKey} color={bright} triggerKey={ringKey} delayMs={Math.max(0, kineticDelay - 40)} />}
          {(boss === 'suspense' || boss === 'flip') && <i className={`wr-card-aura${boss === 'flip' ? ' is-fading' : ''}`} aria-hidden />}
          {boss === 'suspense' && (
            <button type="button" className="wr-suspense-note" onClick={flipNow}>
              {deck.kind === 'wallet' ? 'Unearthing your 2026 species · Tap to flip' : 'Unearthing Solana 2026 · Tap to flip'}
            </button>
          )}
          {burst && (
            <div className="wr-holo-burst" aria-hidden>
              <i className="wr-burst-ring" />
              <i className="wr-burst-ring is-2" />
              {BURST.map((s, i) => (
                <i key={i} className={`wr-burst-star is-${s.shape}`} style={{ '--a': `${s.angle}deg`, '--k': s.dist, '--s': `${s.size}px`, background: s.color } as CSSProperties} />
              ))}
            </div>
          )}
          <CollectorCard
            key={card.id}
            card={card}
            deck={deck}
            world={world}
            reducedMotion={reducedMotion}
            tilt={finale && boss !== 'suspense' && !flippedBack}
            flip={flip}
            flippedBack={finale && !railWaiting && flippedBack}
            kinetic={kinetic}
            kineticDelay={kineticDelay}
            interactive
            onRaceChange={setRaceActive}
            onScrubTs={onScrubTs}
            onActivate={
              boss === 'suspense'
                ? flipNow
                : finale && !railWaiting
                  ? () => {
                      sound.playCardFlip(true);
                      setFlippedBack((f) => !f);
                      onCelebrate?.();
                    }
                  : undefined
            }
            label={
              boss === 'suspense'
                ? 'Flip the Holo card'
                : finale && !railWaiting
                  ? flippedBack
                    ? 'Show Holo card front'
                    : 'Inspect Holo card back'
                  : undefined
            }
          />
          {finale && !railWaiting && (
            <button
              type="button"
              className="wr-flip-hint"
              onClick={() => {
                sound.playCardFlip(true);
                setFlippedBack((f) => !f);
                onCelebrate?.();
              }}
            >
              ↺ {flippedBack ? 'Show card front' : 'Flip card to inspect back'}
            </button>
          )}
        </div>

        {finale ? (
          <div className={`wr-rail${railWaiting ? ' is-waiting' : boss === 'done' ? ' is-entering' : ''}`} aria-hidden={railWaiting || undefined}>
            <h2>
              You pulled <span className="wr-gold wr-nowrap">{deck.holoTier}</span>
            </h2>
            <p className="wr-rail-line">{deck.windowLabel} · last 12 months</p>
            <button type="button" className="wr-btn wr-btn-gold wr-btn-xl wr-share" onClick={onOpenStudio}>
              Collector Studio &amp; Film <ArrowIcon />
            </button>
            <p className={`wr-share-note${share.note ? (share.note.ok ? ' is-ok' : ' is-bad') : ''}`} role="status" aria-live="polite">
              {share.note?.text ?? ''}
            </p>
            <div className="wr-secondary">
              {deck.kind === 'solana' ? (
                <button type="button" className="wr-btn wr-finale-secondary" onClick={onWalletPack}>Your Wallet <ArrowIcon /></button>
              ) : (
                onLedger && <button type="button" className="wr-btn wr-finale-secondary" onClick={onLedger}>Full Ledger</button>
              )}
              <div className="wr-more" ref={menu}>
                <button ref={moreButton} type="button" className="wr-icon-step" aria-label="More actions" aria-expanded={moreOpen} aria-controls={moreOpen ? moreId : undefined} onClick={() => setMoreOpen(!moreOpen)}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
                    <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
                  </svg>
                </button>
                {moreOpen && (
                  <div id={moreId} className="wr-more-actions">
                    <button type="button" onClick={() => { setMoreOpen(false); moreButton.current?.focus(); void share.share(); }} disabled={share.busy}>Quick Share</button>
                    <button type="button" onClick={() => { setMoreOpen(false); moreButton.current?.focus(); share.postX(); }}>Post caption on X</button>
                    <button type="button" onClick={() => { setMoreOpen(false); moreButton.current?.focus(); void share.save('4:5'); }} disabled={share.busy}>Save 4:5 PNG</button>
                    <button type="button" onClick={() => { setMoreOpen(false); moreButton.current?.focus(); void share.save('9:16'); }} disabled={share.busy}>Save 9:16 Story PNG</button>
                    <button type="button" onClick={onSpread}>View All {total} Cards</button>
                    <button type="button" onClick={onShorts}>Watch Solana Stories</button>
                    <button type="button" onClick={onRipAgain}>Rip Again</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="wr-controls">
            <div className="wr-controls-quiet">
              <button type="button" className="wr-icon-step" onClick={() => onGo(index - 1)} disabled={index === 0} aria-label="Previous card">
                <ArrowIcon dir="left" />
              </button>
              <Count index={index} total={total} />
            </div>
            <button type="button" className={`wr-btn wr-btn-xl wr-next ${nextIsHolo ? 'wr-btn-gold' : 'wr-btn-primary'}`} onClick={() => onGo(index + 1)}>
              {nextIsHolo ? 'Reveal Holo Card' : 'Next Moment'} <ArrowIcon />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Stage 3 · The binder spread
// ---------------------------------------------------------------------------

function SpreadStage({
  deck,
  shareInFlightRef,
  world,
  privacy,
  reducedMotion,
  onOpenStudio,
  onInspect,
  onRipAgain,
  onShorts,
}: {
  deck: WrappedDeck;
  shareInFlightRef: RefObject<boolean>;
  world: WorldData;
  privacy: CollectorPrivacy;
  reducedMotion: boolean;
  onOpenStudio: () => void;
  onInspect: (i: number) => void;
  onRipAgain: () => void;
  onShorts: () => void;
}) {
  const share = useShareActions(deck, world, true, shareInFlightRef, privacy);
  const n = deck.cards.length;
  const cols = n > 8 ? 5 : 4;
  const [position, setPosition] = useState(0);
  return (
    <section className="wr-spread" style={{ '--cols': cols, '--rows': Math.ceil(n / cols) } as CSSProperties} aria-label={`${deck.packTitle}: all ${n} cards`}>
      <h2 className="wr-spread-title">
        {deck.packTitle} <span className="wr-muted">· {deck.windowLabel}</span>
      </h2>
      <span className="wr-spread-position wr-tab">{pad2(position + 1)} / {pad2(n)} · Swipe</span>
      <div className="wr-spread-row" onScroll={(event) => {
        const row = event.currentTarget;
        const first = row.children[0];
        const second = row.children[1];
        if (!first || !second) return;
        const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        setPosition(Math.max(0, Math.min(n - 1, Math.round(row.scrollLeft / stride))));
      }}>
        {deck.cards.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className={`wr-spread-slot${c.rarity === 'holo' ? ' is-holo' : ''}`}
            style={{ '--i': i } as CSSProperties}
            onClick={() => onInspect(i)}
            aria-label={`Open card ${pad2(i + 1)}: ${c.title}`}
          >
            <CollectorCard card={c} deck={deck} world={world} reducedMotion={reducedMotion} tilt={false} mini />
          </button>
        ))}
      </div>
      <div className="wr-spread-actions">
        <button type="button" className="wr-btn wr-btn-gold" onClick={onOpenStudio}>
          Collector Studio &amp; Film <ArrowIcon />
        </button>
        <button type="button" className="wr-btn wr-btn-ghost" onClick={onRipAgain}>
          Rip Again
        </button>
        <button type="button" className="wr-btn wr-btn-ghost" onClick={onShorts}>
          Watch Solana Stories <ArrowIcon />
        </button>
        {share.note && (
          <span className={`wr-share-note ${share.note.ok ? 'is-ok' : 'is-bad'}`} role="status">
            {share.note.text}
          </span>
        )}
      </div>
    </section>
  );
}
