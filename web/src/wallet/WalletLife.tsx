// Origins WalletLife.
//
// Your wallet's life: the same world and engine as Solana's life (docs/VISION.md §3, "one engine,
// two lives"), walked forward in time from the wallet's hatch to today across stops 00–11.
//
// Desktop (≥768px) scroll-snaps from stop to stop: an eased camera glides between stop dates on
// <WorldScene /> and holds on each, with the corner HUD, the keys and the bottom-left stop stepper.
// Phone taps through the same stops. Stop 00 is the incubating scene while the SSE stream reads the
// wallet; stop 01 plays the real hatch on the wallet's hatch date.
//
// The gecko is the RiggedGecko (inside WorldScene, and the finale's Solana gecko); every other
// character is an AnimatedCreature placing a master file verbatim (docs/CHARACTER.md §7).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { WalletLife as WalletLifeData, WalletProgressEvent, WorldData } from '../../../shared/types.ts';
import { AnimatedCreature, RiggedGecko, sound } from '../anim/index.ts';
import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import { useViewport } from '../hooks/useViewport.ts';
import { NIGHT_PALETTE, PALETTES, lerpPalette, type EraPalette } from '../world/palettes.ts';
import { StoryStepper, useMomentClock, useWheelStep } from '../world/StoryStepper.tsx';
import { DAY_MS, FOCUS_FRAC, buildPriceSampler, buildViewport, eraAt, fmtUsd, slopeAngleDeg, type TerrainViewport } from '../world/terrain.ts';
import { WorldScene, type WorldCreaturePlacement, type WorldMomentEffect } from '../world/WorldScene.tsx';
import markUrl from '../art/gecko/mark.svg';
import { ShareCard } from './ShareCard.tsx';
import { ERA_COLORS, HABITAT_COLORS, buildIncubatingStop, buildWalletStops, habitatLegend, survivalBadge, type WalletStop } from './stops.ts';
import { useWalletLife } from './useWalletLife.ts';
import { WalletPicker } from './WalletPicker.tsx';
import { WalletLedgerDrawer } from './WalletLedgerDrawer.tsx';
import { ShortcutOverlay, isTypingTarget } from '../solana/ShortcutOverlay.tsx';
import { ArrowIcon } from '../ui/icons.tsx';
import '../styles/wallet.css';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';

export interface WalletLifeProps {
  world: WorldData;
  /** The wallet being walked, or null to show the picker. */
  address: string | null;
  onPick: (address: string) => void;
  /** Back to the picker ("Another wallet"). */
  onAnotherWallet: () => void;
  /** Back to Solana's life. */
  onSolana: () => void;
  /** Switch to another top-level view. */
  onNavigate: (mode: AppMode) => void;
}

export function WalletLife({ world, address, onPick, onAnotherWallet, onSolana, onNavigate }: WalletLifeProps) {
  const { desktop, reducedMotion } = useViewport();
  if (!address) return <WalletPicker world={world} desktop={desktop} onPick={onPick} onBack={onSolana} />;
  return (
    <WalletWalk
      key={address}
      world={world}
      address={address}
      desktop={desktop}
      reducedMotion={reducedMotion}
      onAnotherWallet={onAnotherWallet}
      onSolana={onSolana}
      onNavigate={onNavigate}
      onPick={onPick}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** Ground travel per day, in scene units, so the gecko's gait matches the camera's glide. */
const UNITS_PER_DAY = 1600 / 280;

/** Eases a value toward its target on rAF and stops once it settles (no idle re-renders). */
function useEased(target: number, reducedMotion: boolean, rate = 0.12): number {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    if (reducedMotion) {
      valueRef.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const tick = () => {
      const diff = targetRef.current - valueRef.current;
      if (Math.abs(diff) < 0.001) {
        valueRef.current = targetRef.current;
        setValue(valueRef.current);
        return;
      }
      valueRef.current += diff * rate;
      setValue(valueRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reducedMotion, rate]);

  return value;
}

/** The camera between two stops: eased in time so it dwells on each stop and glides between. */
function cameraAt(stops: WalletStop[], pos: number, desktop: boolean): { focusTs: number; spanDays: number; focusFrac: number } {
  const i = clamp(Math.floor(pos), 0, stops.length - 1);
  const j = Math.min(stops.length - 1, i + 1);
  const t = smoothstep(clamp(pos - i, 0, 1));
  const frac = (s: WalletStop) => s.focusFrac ?? (desktop ? FOCUS_FRAC.desktop : FOCUS_FRAC.portrait);
  return {
    focusTs: lerp(stops[i].focusTs, stops[j].focusTs, t),
    spanDays: lerp(stops[i].spanDays, stops[j].spanDays, t),
    focusFrac: lerp(frac(stops[i]), frac(stops[j]), t),
  };
}

/** Overlay opacity: full on a stop, gone halfway between two. */
const overlayOpacity = (pos: number) => clamp(1 - (Math.abs(pos - Math.round(pos)) - 0.1) / 0.28, 0, 1);

/** The weather sample (storm, plant density) for the day nearest `ts`. */
function weatherAt(world: WorldData, ts: number): { storm: number; volumeNorm: number } {
  const { daily, weather } = world;
  if (daily.length === 0 || weather.length === 0) return { storm: 0, volumeNorm: 0.5 };
  let lo = 0;
  let hi = daily.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (daily[mid].ts < ts) lo = mid + 1;
    else hi = mid;
  }
  const w = weather[Math.min(lo, weather.length - 1)];
  return { storm: w?.storm ?? 0, volumeNorm: w?.volumeNorm ?? 0.5 };
}

/** The top of an asset placed at `y` with `scale`, from its master viewBox (origin-relative). */
function assetTop(name: CreatureKey, y: number, scale: number): number {
  const minY = Number(ART[name].viewBox.split(/\s+/)[1]);
  return y + (Number.isFinite(minY) ? minY : -80) * scale;
}

/** Stage size for the persona: true to the cast line-up, scaled up as the hero. */
function personaStageScale(id: CreatureKey, desktop: boolean): number {
  const base = id === 'grazer' ? 0.62 : id === 'shellback' ? 1.5 : id === 'mayfly' ? 1.5 : 1.3;
  return base * (desktop ? 1 : 1.3);
}

const FLOATERS = new Set<CreatureKey>(['ancient-one', 'mayfly', 'jellyfish']);

/** A small floating label pill, drawn in the scene so it rides with its character. */
function ScenePill({ x, y, text, accent = false }: { x: number; y: number; text: string; accent?: boolean }) {
  const w = text.length * 9 + 30;
  return (
    <g className="wallet-scene-pill" transform={`translate(${x} ${y})`} aria-hidden>
      <rect x={-w / 2} y={-17} width={w} height={34} rx={17} fill={accent ? '#c4f07a' : 'rgba(20,16,40,0.62)'} stroke="rgba(242,240,250,0.22)" />
      <text x={0} y={6} textAnchor="middle" fill={accent ? '#15122a' : '#f2f0fa'} fontSize={16} fontWeight={600}>
        {text}
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------------------------
// Scene props per stop (light is the renderer's; characters are rigged or master files)
// ---------------------------------------------------------------------------------------------

interface StopScene {
  back: ReactNode;
  front: ReactNode;
}

function stopScene(
  stop: WalletStop,
  life: WalletLifeData,
  vp: TerrainViewport,
  desktop: boolean,
  opacity: number,
  reducedMotion: boolean,
): StopScene {
  const s = desktop ? 1.3 : 1.75;
  const gx = vp.xAtTs(stop.focusTs);
  const gy = vp.yAtTs(stop.focusTs);
  const groundAt = (x: number) => vp.yAtTs(vp.tsAtX(x));
  let back: ReactNode = null;
  let front: ReactNode = null;

  switch (stop.id) {
    case '01':
      back = <circle cx={gx} cy={gy - 60 * s} r={220 * s} fill="url(#origins-soft)" opacity=".4" />;
      break;
    case '05':
      if (life.bestTrade) {
        back = <circle cx={gx} cy={gy - 80 * s} r={330 * s} fill="url(#origins-sun)" opacity=".9" />;
        front = <ArtSprite name="flag" x={gx + 70 * s} y={groundAt(gx + 70 * s)} scale={desktop ? 1.1 : 1.4} />;
      }
      break;
    case '09': {
      const id = life.persona.primary.id as CreatureKey;
      const floating = FLOATERS.has(id);
      const scale = personaStageScale(id, desktop);
      back = <circle cx={gx} cy={gy - 80 * s} r={260 * s} fill="url(#origins-soft)" opacity=".35" />;
      front = (
        <AnimatedCreature
          name={id}
          x={gx}
          y={floating ? gy - 120 * vp.sc : gy}
          scale={scale}
          phaseSeed={life.address}
          reducedMotion={reducedMotion}
        />
      );
      break;
    }
    case '11': {
      if (!desktop) break;
      // Solana's gecko and your persona meet under the copy, each on the lowest ground in its lane,
      // so their heads and labels keep clear of the copy above.
      const lowestX = (x0: number, x1: number) => {
        let best = x0;
        for (let k = 0; k <= 12; k++) {
          const x = lerp(x0, x1, k / 12);
          if (groundAt(x) > groundAt(best)) best = x;
        }
        return best;
      };
      const solX = lowestX(vp.W * 0.1, vp.W * 0.2);
      const youX = lowestX(vp.W * 0.26, vp.W * 0.36);
      const solY = groundAt(solX);
      const solTs = vp.tsAtX(solX);
      const geckoScale = 1.05;
      const id = life.persona.primary.id as CreatureKey;
      const floating = FLOATERS.has(id);
      const youScale = personaStageScale(id, true) * 0.68;
      const youY = floating ? groundAt(youX) - 90 : groundAt(youX);
      front = (
        <g>
          <RiggedGecko
            x={solX}
            y={solY}
            scale={geckoScale}
            slopeDeg={slopeAngleDeg(solTs, vp.yAtTs, vp.xAtTs)}
            pose="walk"
            reducedMotion={reducedMotion}
          />
          <AnimatedCreature
            name={id}
            x={youX}
            y={youY}
            scale={youScale}
            flipX
            phaseSeed={life.address}
            reducedMotion={reducedMotion}
          />
          <ScenePill x={solX} y={solY - 62 * geckoScale - 26} text="Solana" />
          <ScenePill x={youX} y={assetTop(id, youY, youScale) - 22} text={`You · ${life.persona.primary.name}`} accent />
        </g>
      );
      break;
    }
    default:
      break;
  }

  return {
    back: back ? <g opacity={opacity}>{back}</g> : null,
    front: front ? <g opacity={opacity}>{front}</g> : null,
  };
}

// ---------------------------------------------------------------------------------------------
// The walk (stops 00–11)
// ---------------------------------------------------------------------------------------------

interface WalkProps {
  world: WorldData;
  address: string;
  desktop: boolean;
  reducedMotion: boolean;
  onAnotherWallet: () => void;
  onSolana: () => void;
  onNavigate: (mode: AppMode) => void;
  onPick: (address: string) => void;
}

function WalletWalk(props: WalkProps) {
  const { life, progress, error, reset } = useWalletLife(props.address);

  if (error) return <WalletError {...props} message={error} onRetry={reset} />;
  if (!life) return <Incubating {...props} progress={progress} />;
  return props.desktop ? <DesktopWalk {...props} life={life} /> : <MobileWalk {...props} life={life} />;
}

/** What every view of a loaded walk shares: stops, camera, set pieces, scene and HUD numbers. */
/** The wallet summit's flags (scene px, portrait): its own at 70 × 1.75 ahead, scale 1.4; the ATH flag 158 × 1.3 ahead, scale 1.3. */
const SUMMIT_FLAGS = [
  { lead: 70 * 1.75, scale: 1.4 },
  { lead: 158 * 1.3, scale: 1.3 },
] as const;
/** The flag art's height above its foot (props/flag.svg viewBox top), plus room for the cloth's wave and pop. */
const FLAG_ART_TOP = 190 + 14;
/** The flag cloth's top stays at least this far (CSS px) below the hero copy. */
const SUMMIT_COPY_GAP_PX = 24;
/** The deepest the summit may lower its horizon (scene px). */
const SUMMIT_HORIZON_MAX = 380;

/**
 * Portrait summit (stop 05): how far (scene px) the horizon drops so the top of every flag's cloth sits
 * at least 24px below the bottom of the hero copy. 0 on desktop, or before the copy is measured.
 */
function summitHorizon(stops: WalletStop[], world: WorldData, desktop: boolean, copyBottomPx: number | null): number {
  if (desktop || copyBottomPx === null) return 0;
  const st = stops.find((x) => x.moment === 'summit');
  if (!st) return 0;
  const vp = buildViewport({ daily: world.daily, focusTs: st.focusTs, spanDays: st.spanDays, desktop: false, focusFrac: st.focusFrac });
  const gx = vp.xAtTs(st.focusTs);
  const tops = SUMMIT_FLAGS.map((f) => vp.yAtTs(vp.tsAtX(gx + f.lead)) - FLAG_ART_TOP * f.scale);
  const fit = Math.max(window.innerWidth / vp.W, window.innerHeight / vp.H);
  const oy = window.innerHeight - vp.H * fit;
  const clearY = (copyBottomPx + SUMMIT_COPY_GAP_PX - oy) / fit;
  return clamp(clearY - Math.min(...tops), 0, SUMMIT_HORIZON_MAX);
}

function useWalkModel(
  world: WorldData,
  life: WalletLifeData,
  pos: number,
  target: number,
  desktop: boolean,
  reducedMotion: boolean,
  copyBottomPx: number | null = null,
) {
  const stops = useMemo(() => buildWalletStops(life, world, { desktop }), [life, world, desktop]);
  const priceAt = useMemo(() => buildPriceSampler(world.daily), [world.daily]);
  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : Date.now();
  const hatchTs = stops[0].focusTs;

  const p = clamp(pos, 0, stops.length - 1);
  const activeIndex = Math.round(p);
  const stop = stops[activeIndex];
  const opacity = overlayOpacity(p);
  const settled = opacity > 0.6;
  const { focusTs, spanDays, focusFrac } = cameraAt(stops, p, desktop);
  // The portrait summit lowers its horizon under the copy, eased in and out over the glide like the camera.
  const summitAt = stops.findIndex((x) => x.moment === 'summit');
  const summitDrop = useMemo(() => summitHorizon(stops, world, desktop, copyBottomPx), [stops, world, desktop, copyBottomPx]);
  const horizonShift = summitAt < 0 ? 0 : summitDrop * smoothstep(clamp(1 - Math.abs(p - summitAt), 0, 1));

  const vp = buildViewport({ daily: world.daily, focusTs, spanDays, desktop, focusFrac, horizonShift });
  const scene = stopScene(stop, life, vp, desktop, opacity, reducedMotion);

  // Set pieces: hatch on stop 01, the impact(s) and the summit play once each time you arrive.
  const momentKind = settled ? stop.moment : null;
  const momentProgress = useMomentClock(momentKind ? stop.id : null, momentKind, reducedMotion);
  const momentEffect: WorldMomentEffect | null = momentKind ? { kind: momentKind, progress: momentProgress, ts: stop.focusTs } : null;

  // The share finale's night sky fades in from stop 10's era sky.
  const era = eraAt(focusTs, world.eras);
  const nightT = clamp(p - (stops.length - 2), 0, 1);
  let paletteOverride: EraPalette | undefined;
  if (nightT > 0) paletteOverride = nightT >= 1 || !era ? NIGHT_PALETTE : lerpPalette(PALETTES[era.id], NIGHT_PALETTE, nightT);

  const geckoPose = settled ? stop.geckoPose : 'walk';
  const isShare = stop.share && settled;

  // Motion signals: gait distance, facing (turns round when you scroll back) and scroll speed.
  const prevPos = useRef(p);
  const scrollVelocity = clamp(Math.abs(p - prevPos.current) * 12, 0, 1);
  useEffect(() => {
    prevPos.current = p;
    sound.setScrollSpeed(scrollVelocity);
  });
  const geckoFacing: 1 | -1 = target < p - 0.02 ? -1 : 1;
  const distanceWalked = ((focusTs - hatchTs) / DAY_MS) * UNITS_PER_DAY;

  const eraId = era?.id;
  useEffect(() => {
    if (eraId) sound.setChapter(eraId);
  }, [eraId]);

  const weather = weatherAt(world, focusTs);
  const hudEra = isShare ? 'Today' : era?.earthEra ?? '…';
  const hudTs = Math.min(focusTs, latestTs);
  const day = Math.max(1, Math.round((hudTs - hatchTs) / DAY_MS));
  const hudMeta = `day ${day.toLocaleString('en-US')} · SOL ${fmtUsd(priceAt(hudTs))}`;

  return {
    stops,
    stop,
    activeIndex,
    opacity,
    focusTs,
    spanDays,
    focusFrac,
    horizonShift,
    scene,
    paletteOverride,
    activeEraId: eraId,
    geckoPose,
    geckoFacing,
    distanceWalked,
    scrollVelocity,
    hatchProgress: stop.moment === 'hatch' ? momentProgress : 1,
    momentEffect,
    weather,
    isShare,
    hatchTs,
    latestTs,
    hudEra,
    hudMeta,
    trail: p < stops.length - 1.5 ? { fromTs: hatchTs, toTs: focusTs } : undefined,
  };
}

type WalkModel = ReturnType<typeof useWalkModel>;

/** The world under a loaded walk, identical on desktop and phone apart from the frame. */
function WalkScene({
  world,
  m,
  desktop,
  reducedMotion,
  onInspect,
}: {
  world: WorldData;
  m: WalkModel;
  desktop: boolean;
  reducedMotion: boolean;
  onInspect: (c: WorldCreaturePlacement) => void;
}) {
  return (
    <WorldScene
      daily={world.daily}
      eras={world.eras}
      focusTs={m.focusTs}
      spanDays={m.spanDays}
      focusFrac={m.focusFrac}
      horizonShift={m.horizonShift}
      desktop={desktop}
      paletteOverride={m.paletteOverride}
      activeEraId={m.isShare ? undefined : m.activeEraId}
      geckoPose={m.geckoPose}
      geckoFacing={m.geckoFacing}
      distanceWalked={m.distanceWalked}
      hatchProgress={m.hatchProgress}
      scrollVelocity={m.scrollVelocity}
      stormIntensity={m.isShare ? 0 : m.weather.storm}
      volumeNorm={m.weather.volumeNorm}
      momentEffect={m.momentEffect}
      creatures={m.stop.creatures}
      fossils={m.stop.fossils}
      oneEraPerFrame={!m.isShare}
      onInspectCreature={onInspect}
      backProps={m.scene.back}
      frontProps={m.scene.front}
      showTodayFog
      showWalkTrail={m.trail}
      showAthFlag={m.stop.moment === 'summit'}
      reducedMotion={reducedMotion}
      className="origins-world"
      ariaLabel={`Your wallet's walk over Solana's ground: stop ${m.stop.id}, ${m.stop.name}`}
    />
  );
}

/** Tap-to-inspect: a creature's name and number, cleared when you move on. */
function useInspect(stopId: string) {
  const [inspected, setInspected] = useState<WorldCreaturePlacement | null>(null);
  useEffect(() => setInspected(null), [stopId]);
  useEffect(() => {
    if (!inspected) return;
    const t = window.setTimeout(() => setInspected(null), 4500);
    return () => window.clearTimeout(t);
  }, [inspected]);
  return [inspected, setInspected] as const;
}

function InspectCard({ creature }: { creature: WorldCreaturePlacement | null }) {
  if (!creature) return null;
  return (
    <div className="wallet-inspect" role="status">
      <strong>{creature.label}</strong>
      {(creature.detail || creature.metric) && (
        <span>{[creature.detail, creature.metric].filter(Boolean).join(' · ')}</span>
      )}
    </div>
  );
}

// --- Desktop --------------------------------------------------------------------------------

function DesktopWalk({ world, life, reducedMotion, onAnotherWallet, onSolana, onNavigate, onPick }: WalkProps & { life: WalletLifeData }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState(0);
  const pos = useEased(target, reducedMotion);
  const m = useWalkModel(world, life, pos, target, true, reducedMotion);
  const [inspected, setInspected] = useInspect(m.stop.id);
  const n = m.stops.length;

  const onScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setTarget(max > 0 ? (el.scrollTop / max) * (n - 1) : 0);
  };

  const targetRef = useRef(target);
  targetRef.current = target;

  const goTo = useCallback(
    (i: number) => {
      const idx = clamp(i, 0, n - 1);
      setTarget(idx);
      const el = trackRef.current;
      if (!el) return;
      const max = el.scrollHeight - el.clientHeight;
      el.scrollTo({ top: (idx / (n - 1)) * max, behavior: reducedMotion ? 'auto' : 'smooth' });
    },
    [n, reducedMotion],
  );
  useWheelStep(trackRef, (dir) => goTo(Math.round(targetRef.current) + dir), true);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const shortcuts = useWalkShortcuts(ledgerOpen, setLedgerOpen);
  const blockedRef = useRef(false);
  blockedRef.current = ledgerOpen || shortcuts.open;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blockedRef.current) return; // an open drawer or guide owns the keyboard
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      if (isTypingTarget(el)) return;
      const space = e.key === ' ';
      if (space && el?.tagName === 'BUTTON') return; // a focused button owns Space
      const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || (space && !e.shiftKey);
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || (space && e.shiftKey);
      if (!fwd && !back) return;
      e.preventDefault();
      goTo(Math.round(targetRef.current) + (fwd ? 1 : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo]);

  return (
    <div className="origins-app wallet-life">
      <div className="origins-scroll wallet-scroll" ref={trackRef} onScroll={onScroll}>
        <div className="origins-sticky">
          <WalkScene world={world} m={m} desktop reducedMotion={reducedMotion} onInspect={setInspected} />
          <WalletBrand onNavigate={onNavigate} onAnotherWallet={onAnotherWallet} />
          <CornerHud era={m.hudEra} meta={m.hudMeta} />

          {m.stop.share ? (
            <ShareStage life={life} world={world} opacity={m.opacity} onAnotherWallet={onAnotherWallet} onSolana={onSolana} />
          ) : (
            <StopHero stop={m.stop} count={n} life={life} opacity={m.opacity} desktop />
          )}

          <InspectCard creature={inspected} />
          <LedgerDock life={life} onPick={onPick} open={ledgerOpen} onOpenChange={setLedgerOpen} />

          <StoryStepper
            index={m.activeIndex}
            count={n}
            label={m.stop.name}
            names={m.stops.map((st) => st.name)}
            onGo={goTo}
          />
          {m.activeIndex === 0 && (
            <p className="wallet-hint">
              Scroll or press <ArrowIcon /> to walk
            </p>
          )}
          {shortcuts.overlay}
        </div>
        <div className="wallet-track" style={{ height: `${(n - 1) * 75}vh` }}>
          {m.stops.map((st, i) => (
            // The track starts below the 100vh sticky stage, so stop i snaps at scrollTop i × 75vh.
            <span key={st.id} className="wallet-snap" style={{ top: `${i * 75 - 100}vh` }} aria-hidden />
          ))}
        </div>
      </div>
    </div>
  );
}

// --- Mobile -----------------------------------------------------------------------------------

function MobileWalk({ world, life, reducedMotion, onAnotherWallet, onSolana, onNavigate, onPick }: WalkProps & { life: WalletLifeData }) {
  const [index, setIndex] = useState(0);
  const pos = useEased(index, reducedMotion, 0.14);
  const [summitCopy, heroRef] = useSummitCopyBottom();
  const m = useWalkModel(world, life, pos, index, false, reducedMotion, summitCopy);
  const [inspected, setInspected] = useInspect(m.stop.id);
  const n = m.stops.length;
  const prev = () => setIndex((i) => clamp(i - 1, 0, n - 1));
  const next = () => setIndex((i) => clamp(i + 1, 0, n - 1));
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const shortcuts = useWalkShortcuts(ledgerOpen, setLedgerOpen);
  const blockedRef = useRef(false);
  blockedRef.current = ledgerOpen || shortcuts.open;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blockedRef.current) return; // an open drawer or guide owns the keyboard
      if (isTypingTarget(e.target)) return;
      if (e.key === 'ArrowRight') setIndex((i) => clamp(i + 1, 0, n - 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => clamp(i - 1, 0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n]);

  return (
    <div className="origins-mobile wallet-mobile">
      <div className="origins-mobile-world">
        <WalkScene world={world} m={m} desktop={false} reducedMotion={reducedMotion} onInspect={setInspected} />
      </div>

      <div className="wallet-tap">
        <button type="button" className="wallet-tap-prev" onClick={(e) => tapThrough(e, prev)} disabled={index === 0} aria-label="Previous stop" />
        <button type="button" className="wallet-tap-next" onClick={(e) => tapThrough(e, next)} disabled={index === n - 1} aria-label="Next stop" />
      </div>

      <MobileTop
        filled={index + 1}
        era={m.hudEra}
        meta={m.hudMeta}
        onNavigate={onNavigate}
        label={`Stop ${m.stop.id} of 11: ${m.stop.name}`}
      />

      {m.stop.share ? (
        <div className="wallet-mobile-share" style={{ opacity: m.opacity }}>
          <ShareCard life={life} world={world} compact />
          <div className="wallet-share-links">
            <button type="button" className="origins-pill" onClick={onAnotherWallet}>
              Walk another wallet
            </button>
            <button type="button" className="origins-pill" onClick={onSolana}>
              Solana's life
            </button>
            <a className="origins-pill" href={walletCsvUrl(life.address)} download>
              Download CSV
            </a>
          </div>
        </div>
      ) : (
        <StopHero stop={m.stop} count={n} life={life} opacity={m.opacity} desktop={false} heroRef={m.stop.moment === 'summit' ? heroRef : undefined} />
      )}

      <InspectCard creature={inspected} />
      <LedgerDock life={life} onPick={onPick} open={ledgerOpen} onOpenChange={setLedgerOpen} />
      <p className="origins-mobile-attribution"><Attribution variant="compact" /></p>
      {shortcuts.overlay}
    </div>
  );
}

/**
 * The walk's letter keys: "?" opens the Field Guide controls, L opens the Ledger & compare drawer.
 * Both stand down while either is open or a text field has focus.
 */
function useWalkShortcuts(ledgerOpen: boolean, setLedgerOpen: (open: boolean) => void): { open: boolean; overlay: ReactNode } {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (open || ledgerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (e.key === '?') {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setLedgerOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, ledgerOpen, setLedgerOpen]);
  return { open, overlay: <ShortcutOverlay open={open} onClose={close} /> };
}

/** The tap zones cover the scene: a tap on a creature inspects it; anywhere else (or a key press) walks. */
function tapThrough(e: ReactMouseEvent, walk: () => void): void {
  const creature =
    e.detail > 0
      ? document
          .elementsFromPoint(e.clientX, e.clientY)
          .map((el) => el.closest('[data-creature][role="button"]'))
          .find((el) => el !== null)
      : undefined;
  if (creature) creature.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  else walk();
}

function MobileTop({
  filled,
  era,
  meta,
  onNavigate,
  label,
}: {
  filled: number;
  era: string;
  meta: string;
  onNavigate: (mode: AppMode) => void;
  label?: string;
}) {
  return (
    <div className="origins-mobile-top wallet-mobile-top">
      <div className="origins-progress" role="progressbar" aria-valuemin={0} aria-valuemax={11} aria-valuenow={filled} aria-valuetext={label}>
        {Array.from({ length: 11 }, (_, i) => (
          <span key={i} className={i < filled ? 'origins-progress-on' : ''} />
        ))}
      </div>
      <div className="origins-mobile-brand">
        <span className="wallet-mobile-badge">
          <span className="wallet-mark-circle">
            <img src={markUrl} alt="" />
          </span>
          <span className="origins-brand-name">Origins</span>
        </span>
        <span className="wallet-mobile-actions">
          <SoundToggle />
          <ModeSwitch mode="wallet" onNavigate={onNavigate} compact />
        </span>
      </div>
      <div className="origins-mobile-era">
        <span>{era}</span>
        <span className="origins-mobile-era-meta">{meta}</span>
      </div>
    </div>
  );
}

// --- HUD pieces -------------------------------------------------------------------------------

/** The bottom-right utility dock: one frosted pill that opens the Specimen Ledger & Compare drawer. */
function LedgerDock({
  life,
  onPick,
  open,
  onOpenChange: setOpen,
}: {
  life: WalletLifeData;
  onPick: (address: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = useCallback(() => setOpen(false), [setOpen]);
  return (
    <div className="wallet-dock">
      <button type="button" className="origins-pill origins-pill-sm wallet-dock-ledger" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M5 5.5h9M5 10h9M5 14.5h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M17 9v10M14 16l3 3 3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
        <span className="wallet-dock-long">Ledger &amp; compare</span>
        <span className="wallet-dock-short">Ledger</span>
      </button>
      <WalletLedgerDrawer life={life} open={open} onClose={close} onWalk={onPick} />
    </div>
  );
}

/** Muted by default; the first unmute is a user gesture, which is what lets Web Audio start. */
function SoundToggle() {
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  return (
    <button
      type="button"
      className="origins-pill origins-pill-sm wallet-sound"
      onClick={() => sound.toggleMute()}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      title={muted ? 'Sound off' : 'Sound on'}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </button>
  );
}

function WalletBrand({ onNavigate, onAnotherWallet }: { onNavigate: (mode: AppMode) => void; onAnotherWallet: () => void }) {
  return (
    <div className="wallet-brand">
      <img src={markUrl} alt="" className="origins-brand-mark" />
      <div className="origins-brand-text">
        <span className="origins-brand-name">Origins</span>
        <span className="origins-brand-src"><Attribution variant="compact" /></span>
      </div>
      <div className="wallet-switch">
        <ModeSwitch mode="wallet" onNavigate={onNavigate} />
        <button type="button" className="origins-pill origins-pill-sm" onClick={onAnotherWallet}>
          Another wallet
        </button>
        <SoundToggle />
      </div>
    </div>
  );
}

function CornerHud({ era, meta }: { era: string; meta: string }) {
  return (
    <div className="origins-corner wallet-corner">
      <div className="origins-corner-text">
        <span className="origins-corner-era">{era}</span>
        <span className="origins-corner-meta">{meta}</span>
      </div>
      <div className="wallet-corner-rule" aria-hidden>
        <span className="origins-corner-circle" />
        <span className="origins-corner-line" />
      </div>
    </div>
  );
}

/** Big-number size that keeps long words on one line (walk-v2: min(124, 1700 / length) at 1600 wide). */
function bigStyle(text: string, desktop: boolean): CSSProperties {
  const len = Math.max(4, text.length);
  return desktop
    ? { fontSize: `min(6.5vw, ${(66 / len).toFixed(2)}vw, 12vh)` }
    : { fontSize: `min(16.5vw, ${(158 / len).toFixed(2)}vw, 9vh)` };
}

/** Ink on bright chips, white on dark ones (WCAG relative luminance, picks the higher contrast). */
function chipInk(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const inkL = 0.0075; // #15122a
  return (L + 0.05) / (inkL + 0.05) >= 1.05 / (L + 0.05) ? '#15122a' : '#ffffff';
}

/** One plain line per stop on what it measures and what the scene shows (null when it adds nothing). */
function stopNote(stop: WalletStop, life: WalletLifeData): string | null {
  switch (stop.id) {
    case '01':
      return 'Your gecko hatches on the day of your wallet’s first transaction.';
    case '02':
      return life.firstCreature ? 'The first token you bought, drawn as a creature from its CoinGecko data.' : null;
    case '03':
      return 'The eras of Solana’s ground your wallet has walked through.';
    case '04':
      return 'Your trades, grouped by CoinGecko token category.';
    case '05':
      return stop.moment ? 'Your best trade, flagged on the day it happened.' : null;
    case '06':
      return stop.moment ? 'An asteroid lands on the day of your biggest loss.' : null;
    case '07':
      return 'Tokens you held that died (95% or more below their high, or under $1k liquidity) rest here as fossils.';
    case '08':
      return 'How long you hold a token before you sell it.';
    case '09':
      return 'Your species, picked by rules over your trades and balances.';
    case '10':
      return 'What your wallet holds now, drawn as a herd on today’s ground.';
    default:
      return null;
  }
}

/**
 * The bottom (CSS px from the frame top, ignoring the entrance transform) of the summit stop's hero copy,
 * kept fresh as it resizes; it holds its last value once the walk moves on.
 */
function useSummitCopyBottom(): [number | null, (el: HTMLElement | null) => void] {
  const [bottom, setBottom] = useState<number | null>(null);
  const roRef = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    roRef.current?.disconnect();
    roRef.current = null;
    if (!el) return;
    const read = () => setBottom((b) => {
      const n = el.offsetTop + el.offsetHeight;
      return b !== null && Math.abs(b - n) < 1 ? b : n;
    });
    read();
    if (typeof ResizeObserver !== 'undefined') {
      roRef.current = new ResizeObserver(read);
      roRef.current.observe(el);
    }
  }, []);
  useEffect(() => () => roRef.current?.disconnect(), []);
  return [bottom, ref];
}

function StopHero({
  stop,
  count,
  life,
  opacity,
  desktop,
  heroRef,
}: {
  stop: WalletStop;
  count: number;
  life: WalletLifeData;
  opacity: number;
  desktop: boolean;
  heroRef?: (el: HTMLElement | null) => void;
}) {
  const legend = habitatLegend(life.habitats).filter((h) => h.sharePct > 0);
  const note = stop.explain ?? stopNote(stop, life);
  const badge = stop.id === '07' ? survivalBadge(life) : null;
  return (
    <section
      ref={heroRef}
      className={`wallet-hero${desktop ? '' : ' wallet-hero-mobile'}${badge ? ' wallet-hero-has-badge' : ''}`}
      style={{ opacity, transform: `translate(${desktop ? '0' : '-50%'}, ${((1 - opacity) * 14).toFixed(1)}px)` }}
      aria-live="polite"
      aria-label={`Stop ${stop.id}: ${stop.name}`}
    >
      <p className="wallet-step">
        Stop {stop.id} / {String(count).padStart(2, '0')} · {stop.name}
      </p>
      <p className="wallet-kicker">{stop.kicker}</p>
      <h1 className="wallet-big" style={bigStyle(stop.big, desktop)}>
        {stop.big}
      </h1>
      {stop.sub && <p className="wallet-sub">{stop.sub}</p>}
      {note && <p className="wallet-note">{note}</p>}

      {stop.id === '03' && life.erasSurvived.length > 0 && (
        <ul className="wallet-era-pills" aria-label="The eras you lived through">
          {life.erasSurvived.map((e, i) => (
            <li
              key={`${e.eraId}-${i}`}
              style={{ background: ERA_COLORS[e.eraId], color: chipInk(ERA_COLORS[e.eraId]) }}
              title={`${e.earthEra} · ${ERA_CRYPTO_META[e.eraId].marketName}`}
            >
              {ERA_CRYPTO_META[e.eraId].shortLabel}
              <span className="sr-only"> ({e.earthEra})</span>
            </li>
          ))}
        </ul>
      )}

      {stop.id === '04' && legend.length > 0 && (
        <div className="wallet-habitat">
          <div className="wallet-habitat-bar" aria-hidden>
            {legend.map((h) => (
              <span key={h.category} style={{ flexGrow: h.sharePct, background: HABITAT_COLORS[h.category] }} />
            ))}
          </div>
          <ul className="wallet-habitat-legend">
            {legend.map((h) => (
              <li key={h.category}>
                <i style={{ background: HABITAT_COLORS[h.category] }} />
                {h.habitatName} {Math.round(h.sharePct)}%
              </li>
            ))}
          </ul>
        </div>
      )}

      {badge && (
        <div className="wallet-benchmark">
          <p className="wallet-benchmark-line">{badge.line}</p>
          <p className="wallet-benchmark-note">{badge.footnote}</p>
        </div>
      )}

      {stop.chips.length > 0 && (
        <ul className="wallet-chips" aria-label="Traits">
          {stop.chips.map((chip) => (
            <li key={chip}>{chip}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Your wallet's life as CSV (server route registered ahead of the JSON one). */
const walletCsvUrl = (address: string) => `/api/wallet/${encodeURIComponent(address)}.csv`;

function ShareStage({
  life,
  world,
  opacity,
  onAnotherWallet,
  onSolana,
}: {
  life: WalletLifeData;
  world: WorldData;
  opacity: number;
  onAnotherWallet: () => void;
  onSolana: () => void;
}) {
  const live = opacity > 0.5;
  return (
    <section
      className="wallet-share-stage"
      style={{ opacity, pointerEvents: live ? 'auto' : 'none' }}
      aria-hidden={!live}
      aria-label="Stop 11: Share card"
    >
      <div className="wallet-share-copy">
        <p className="wallet-kicker">Stop 11 / 11 · Share card</p>
        <h1 className="wallet-share-title">Your walk, on one card</h1>
        <p className="wallet-sub">
          {life.daysAlive.toLocaleString('en-US')} days on Solana's ground. You and Solana's gecko meet at Today.
        </p>
        <div className="wallet-share-links">
          <button type="button" className="origins-btn origins-btn-primary" onClick={onAnotherWallet} tabIndex={live ? 0 : -1}>
            Walk another wallet
          </button>
          <button type="button" className="origins-btn origins-btn-ghost" onClick={onSolana} tabIndex={live ? 0 : -1}>
            Solana's life
          </button>
          <a className="origins-btn origins-btn-ghost" href={walletCsvUrl(life.address)} download tabIndex={live ? 0 : -1}>
            Download CSV
          </a>
        </div>
      </div>
      <div className="wallet-share-card-slot">
        <ShareCard life={life} world={world} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Stop 00 · Incubating (live SSE progress) and the error state
// ---------------------------------------------------------------------------------------------

function Incubating({
  world,
  desktop,
  reducedMotion,
  progress,
  onAnotherWallet,
  onNavigate,
}: WalkProps & { progress: WalletProgressEvent | null }) {
  const stop = useMemo(() => buildIncubatingStop(world), [world]);
  const target = clamp(progress?.percent ?? 4, 0, 100);
  const percent = useEased(target, reducedMotion, 0.08);
  const vp = buildViewport({ daily: world.daily, focusTs: stop.focusTs, spanDays: stop.spanDays, desktop });
  const s = desktop ? 1.3 : 1.75;
  // The egg streaks down where the gecko will stand, under the centred copy, and touches the ground
  // as the scan completes; the hatch then plays on the wallet's real hatch date.
  const ex = vp.xAtTs(stop.focusTs);
  const ground = vp.yAtTs(stop.focusTs);
  const eggScale = desktop ? 1.4 : 1.9;
  const startY = vp.H * (desktop ? 0.42 : 0.46);
  const eggY = lerp(startY, ground - 4, smoothstep(percent / 100));
  const eggCenter = eggY - 38 * eggScale;
  const trail = 160 * s;
  const era = eraAt(stop.focusTs, world.eras);
  const message = progress?.message ?? 'connecting to CoinGecko…';

  const front = (
    <g>
      <defs>
        <linearGradient id="wallet-egg-trail" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <circle cx={ex} cy={eggCenter} r={110 * vp.sc} fill="url(#origins-soft)" opacity=".35" />
      {percent < 99 && (
        <rect x={ex - 14 * s} y={eggCenter - trail} width={28 * s} height={trail} rx={14 * s} fill="url(#wallet-egg-trail)" />
      )}
      <ArtSprite name="egg" x={ex} y={eggY} scale={eggScale} shadow={percent > 96 ? 30 : false} />
    </g>
  );

  const scene = (
    <WorldScene
      daily={world.daily}
      eras={world.eras}
      focusTs={stop.focusTs}
      spanDays={stop.spanDays}
      desktop={desktop}
      activeEraId={era?.id}
      geckoPose="none"
      frontProps={front}
      showTodayFog
      showAthFlag={false}
      reducedMotion={reducedMotion}
      className="origins-world"
      ariaLabel="Your egg, falling toward Solana's ground while CoinGecko reads the wallet"
    />
  );

  const hero = (
    <section className={`wallet-incubate${desktop ? '' : ' wallet-incubate-mobile'}`} role="status" aria-live="polite">
      <h1 className="wallet-incubate-title">Your egg is incubating…</h1>
      <p className="wallet-incubate-msg">{message}</p>
      <div className="wallet-incubate-bar" aria-hidden>
        <span style={{ width: `${percent.toFixed(1)}%` }} />
      </div>
      <span className="sr-only">{Math.round(target)}% read</span>
    </section>
  );

  if (!desktop) {
    return (
      <div className="origins-mobile wallet-mobile">
        <div className="origins-mobile-world">{scene}</div>
        <MobileTop filled={0} era={era?.earthEra ?? '…'} meta="before your hatch" onNavigate={onNavigate} />
        {hero}
        <p className="origins-mobile-attribution"><Attribution variant="compact" /></p>
      </div>
    );
  }

  return (
    <div className="origins-app wallet-life">
      {scene}
      <WalletBrand onNavigate={onNavigate} onAnotherWallet={onAnotherWallet} />
      <CornerHud era={era?.earthEra ?? '…'} meta="before your hatch" />
      {hero}
    </div>
  );
}

function WalletError({
  world,
  desktop,
  reducedMotion,
  message,
  onRetry,
  onAnotherWallet,
  onSolana,
}: WalkProps & { message: string; onRetry: () => void }) {
  const stop = useMemo(() => buildIncubatingStop(world), [world]);
  return (
    <div className="origins-app wallet-life">
      <WorldScene
        daily={world.daily}
        eras={world.eras}
        focusTs={stop.focusTs}
        spanDays={stop.spanDays}
        desktop={desktop}
        geckoPose="none"
        showTodayFog
        showAthFlag={false}
        reducedMotion={reducedMotion}
        className="origins-world"
      />
      <div className="wallet-error" role="alert">
        <span className="wallet-mark-circle wallet-mark-circle-lg">
          <img src={markUrl} alt="" />
        </span>
        <p className="wallet-kicker">Your wallet's life</p>
        <h1>This egg hasn't hatched</h1>
        <p className="wallet-error-msg">{message}</p>
        <div className="wallet-error-actions">
          <button type="button" className="origins-btn origins-btn-primary" onClick={onRetry}>
            Try again
          </button>
          <button type="button" className="origins-btn origins-btn-ghost" onClick={onAnotherWallet}>
            Another wallet
          </button>
          <button type="button" className="origins-btn origins-btn-ghost" onClick={onSolana}>
            Solana's life
          </button>
        </div>
        <p className="origins-attribution"><Attribution variant="footer" /></p>
      </div>
    </div>
  );
}
