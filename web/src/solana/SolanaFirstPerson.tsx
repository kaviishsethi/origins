// Origins SolanaFirstPerson: Solana's life as a playable 3D world (lazy-loaded with Three.js).
//
// You run the real price ridge from Genesis (Mar 2020) to today as a gecko: WASD / arrows move
// relative to the camera, Space jumps, Shift sprints, drag (or click for pointer lock) to look, the
// wheel zooms from a wide vista down to first person (V toggles), G auto-glides. On a phone, a
// left-thumb analog stick, right-side drag to look and a Jump button.
//
// The HUD stays minimal: the top bar (All Worlds, 3D | 2D, 3rd | 1st, sound), a frosted minimap with
// clickable landmarks, one era readout, the milestone trail, Auto-glide and one Learn more button that
// opens the Chapter Data Board. A short banner names each era as you cross into it.
//
// The Solana Living Museum (solanaMuseum.ts): near an exhibit a "Press E · Inspect" pill appears; E,
// a tap on the pill, or a click on the sculpture opens its placard. "Museum · X/24" (or M) opens the
// searchable directory; picking an exhibit glides the gecko there. Explored exhibits persist locally.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { EraId } from '../../../shared/eras.ts';
import type { WorldData } from '../../../shared/types.ts';
import { buildPriceSampler, fmtDate, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { CHAPTER_CATALYSTS, ERA_CRYPTO_META, catalystFor } from '../world/cryptoMeta.ts';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { effectiveCloseDate } from '../wrapped/wrappedDeck.ts';
import { useRwaData } from '../lab/useExtinctionLab.ts';
import {
  GATEWAY_APPROACH_D,
  ROAM,
  TRAIL_LEN,
  buildTrailHeights,
  createFirstPersonScene,
  trailCenterX,
  type ExhibitSpot,
  type FirstPersonScene,
  type Landmark,
  type SceneInput,
  type ScenePose,
  type TrailEra,
} from './firstPersonScene.ts';
import { CATEGORY_LABEL, MUSEUM_ERAS, MUSEUM_EXHIBITS, type ExhibitProof, type MuseumArtifact, type MuseumCategory, type MuseumExhibit, type MuseumTweet } from './solanaMuseum.ts';

/** One milestone of the walk (the same stops the 2D film holds on). */
export interface FirstPersonStop {
  key: string;
  ts: number;
  name: string;
  eraId: EraId;
}

export interface SolanaFirstPersonProps {
  world: WorldData;
  stops: FirstPersonStop[];
  /** A shared `?stop=N` link starts the walk at that stop. */
  startStop: number | null;
  onNavigate: (mode: AppMode) => void;
  /** The top bar's right cluster (3D Walk | 2D Film, sound), compact on a phone. */
  controls: (compact: boolean) => ReactNode;
  /** WebGL failed or was lost: show the 2D film instead. */
  onFallback: () => void;
  renderBoard: (index: number, open: boolean, close: () => void, go: (i: number) => void) => ReactNode;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const tsOf = (date: string) => Date.parse(`${date}T00:00:00Z`);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const monYear = (ts: number) => `${MONTHS[new Date(ts).getUTCMonth()]} ${new Date(ts).getUTCFullYear()}`;
/** "Nov 2022: FTX Collapse" → "NOV 2022". */
const titleWhen = (title: string) => title.split(':')[0].toUpperCase();

const EXHIBIT_SPOTS: ExhibitSpot[] = MUSEUM_EXHIBITS.map((e) => ({
  id: e.id,
  d: e.trailT * TRAIL_LEN,
  rel: e.sideOffset,
  kind: e.sculptureKind,
  color: e.accentColor,
  label: e.shortLabel,
}));
const EXHIBIT_INDEX = new Map(MUSEUM_EXHIBITS.map((e, i) => [e.id, i]));
/** "Built in the Bear: Helius, Jito, Drift & Kamino" → "Helius, Jito, Drift & Kamino". */
const promptName = (e: MuseumExhibit) => (e.title.includes(': ') ? e.title.split(': ')[1] : e.title);

const EXPLORED_KEY = 'origins.museum.explored.v1';
const FAREWELL_MS = 650;
function loadExplored(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(EXPLORED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && EXHIBIT_INDEX.has(id)) : [];
  } catch {
    return [];
  }
}
function saveExplored(ids: string[]) {
  try {
    localStorage.setItem(EXPLORED_KEY, JSON.stringify(ids));
  } catch {
    // Storage is a convenience (private windows may refuse it).
  }
}

/** The arrival banner's name for each chapter (its years come from the chapter's market name). */
const BANNER_TITLE: Partial<Record<EraId, string>> = {
  hadean: 'Genesis',
  'first-life': 'Early DeFi',
  cambrian: 'Solana Summer',
  giants: 'Cycle Peak',
  asteroid: 'Terra & FTX Crash',
  mammals: 'Revival',
  'first-cities': 'All-Time High',
  'ice-age': 'Solana 1.0 & RWAs',
};

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setOn(mq.matches);
    fn();
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return on;
}

/** Blur a button after a pointer click, so Space keeps meaning jump instead of re-pressing it. */
const pointerBlur = (e: ReactMouseEvent<HTMLElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
};
/** Space on these buttons is the game's jump key, never a button press. */
const spaceIsJump = (e: ReactKeyboardEvent) => {
  if (e.key === ' ') e.preventDefault();
};
const hudButton = { onKeyDown: spaceIsJump, onKeyUp: spaceIsJump };

// --- Minimap geometry: today at the top, Genesis at the bottom, sideways stretched to read. ---
const MAP = 152;
const MAP_PAD = 14;
const MAP_D0 = -8;
const MAP_D1 = TRAIL_LEN + 28;
const MAP_X = 80; // ± world x shown
const mapX = (x: number) => MAP / 2 + (x / MAP_X) * (MAP / 2 - MAP_PAD);
const mapY = (d: number) => MAP - MAP_PAD - ((d - MAP_D0) / (MAP_D1 - MAP_D0)) * (MAP - MAP_PAD * 2);
const trailPoints = (d0: number, d1: number) => {
  const pts: string[] = [];
  for (let d = d0; d < d1; d += 6) pts.push(`${mapX(trailCenterX(d)).toFixed(1)},${mapY(d).toFixed(1)}`);
  pts.push(`${mapX(trailCenterX(d1)).toFixed(1)},${mapY(d1).toFixed(1)}`);
  return pts.join(' ');
};
const TRAIL_ALL = trailPoints(0, TRAIL_LEN);
const valleyEdge = (side: number) => {
  const pts: string[] = [];
  for (let d = MAP_D0; d <= MAP_D1; d += 12) pts.push(`${mapX(trailCenterX(d) + side * ROAM).toFixed(1)},${mapY(d).toFixed(1)}`);
  return pts.join(' ');
};
const VALLEY = `${valleyEdge(-1)} ${valleyEdge(1).split(' ').reverse().join(' ')}`;

interface Pin {
  key: string;
  name: string;
  d: number;
}

export function SolanaFirstPerson(p: SolanaFirstPersonProps) {
  const { world, stops } = p;
  const t0 = tsOf(world.genesisDate);
  const t1 = world.daily.length ? world.daily[world.daily.length - 1].ts : t0 + 1;
  const firstDailyTs = world.daily[0]?.ts ?? t0;
  const dOf = useCallback((ts: number) => clamp(((ts - t0) / (t1 - t0)) * TRAIL_LEN, 0, TRAIL_LEN), [t0, t1]);
  const tsAt = useCallback((d: number) => t0 + (d / TRAIL_LEN) * (t1 - t0), [t0, t1]);
  const priceAt = useMemo(() => buildPriceSampler(world.daily), [world.daily]);

  // ---- the world plan: trail heights, eras, monuments, beacons and map pins, all from live data ----
  const plan = useMemo(() => {
    const priceAtD = (d: number) => {
      const ts = tsAt(d);
      return ts < firstDailyTs ? NaN : priceAt(ts);
    };
    const heights = buildTrailHeights(priceAtD, world.ath.price);
    const eras: TrailEra[] = world.eras.map((e, i) => ({
      id: e.id,
      d0: dOf(e.startTs),
      d1: i < world.eras.length - 1 ? dOf(world.eras[i + 1].startTs) : TRAIL_LEN + 1e4,
    }));
    const span = (id: EraId): [number, number] | null => {
      const e = eras.find((x) => x.id === id);
      return e ? [e.d0, Math.min(e.d1, TRAIL_LEN)] : null;
    };
    const landmarks: Landmark[] = [];
    const pins: Pin[] = [];
    const launch = CHAPTER_CATALYSTS.launch;
    landmarks.push({ key: 'genesis', kind: 'genesis', d: 18, span: [-40, 34], label: `${monYear(t0)} · ${launch.short.toUpperCase()}` });
    pins.push({ key: 'genesis', name: 'Genesis', d: 0 });

    const summer = span('cambrian');
    if (summer) {
      const c = CHAPTER_CATALYSTS.summer;
      const d = clamp(c.eventDate ? dOf(tsOf(c.eventDate)) : (summer[0] + summer[1]) / 2, summer[0] + 10, summer[1] - 10);
      landmarks.push({ key: 'summer', kind: 'summer', d, span: summer, label: `${titleWhen(c.title)} · ${c.short.toUpperCase()}` });
      pins.push({ key: 'summer', name: 'Solana Summer', d });
    }

    // Each impact: its documented news day, and SOL's fall from its prior peak.
    const impacts = world.keyMoments.filter((m) => m.kind === 'impact').sort((a, b) => a.ts - b.ts);
    impacts.forEach((m, n) => {
      const c = catalystFor('impact', m.eraId, n);
      const peak = world.daily.reduce((mx, x) => (x.ts <= m.ts ? Math.max(mx, x.price) : mx), 0);
      const fall = peak > 0 ? Math.round((1 - m.price / peak) * 100) : NaN;
      // The crater sits at the crash low, where the ridge bottoms out; its sign names the news.
      const d = dOf(m.ts);
      landmarks.push({
        key: `crater-${n}`,
        kind: 'crater',
        d,
        side: n % 2 === 0 ? 1 : -1,
        scale: n === 1 ? 1.4 : 1,
        label: `${titleWhen(c.title)} · ${c.short.toUpperCase()}${Number.isFinite(fall) ? ` · −${fall}%` : ''}`,
      });
      pins.push({ key: `crater-${n}`, name: c.short, d });
    });

    const revival = span('mammals');
    if (revival) {
      const c = CHAPTER_CATALYSTS.revival;
      const s: [number, number] = [revival[0] + 12, revival[1] - 12];
      const d = (s[0] + s[1]) / 2;
      landmarks.push({ key: 'revival', kind: 'revival', d, span: s, label: c.title.replace(': ', ' · ').toUpperCase() });
      pins.push({ key: 'revival', name: 'Revival', d });
    }

    // The summit observatory stands on the ATH day, the top of the smoothed ridge.
    const athD = dOf(tsOf(world.ath.date));
    landmarks.push({ key: 'summit', kind: 'summit', d: athD, label: `${monYear(tsOf(world.ath.date))} · ALL-TIME HIGH · ${fmtUsd(world.ath.price)}` });
    pins.push({ key: 'summit', name: `All-time high ${fmtUsd(world.ath.price)}`, d: athD });

    // Today's sign hangs just past the end of the trail, over the glass plaza.
    landmarks.push({ key: 'today', kind: 'today', d: TRAIL_LEN + 40, span: [TRAIL_LEN - 70, TRAIL_LEN + 60], label: todayLabel(t1, 0) });
    pins.push({ key: 'today', name: 'Today', d: TRAIL_LEN });

    const input: Omit<SceneInput, 'startD'> = { heights, eras, landmarks, exhibits: EXHIBIT_SPOTS };
    return { input, eras, pins };
  }, [world, dOf, tsAt, priceAt, firstDailyTs, t0, t1]);

  const stopD = useMemo(() => stops.map((s) => dOf(s.ts)), [stops, dOf]);
  const startD = p.startStop !== null && stopD[p.startStop] !== undefined ? stopD[p.startStop] : 2;

  // ---- the scene ----
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<FirstPersonScene | null>(null);
  const fallbackRef = useRef(p.onFallback);
  fallbackRef.current = p.onFallback;
  const navigateRef = useRef(p.onNavigate);
  navigateRef.current = p.onNavigate;
  const [pose, setPose] = useState<ScenePose>(() => ({ d: startD, x: trailCenterX(startD), yaw: 0, speed: 0 }));
  const [auto, setAuto] = useState(false);
  const [moved, setMoved] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [locked, setLocked] = useState(false);
  const [farewell, setFarewell] = useState(false);
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)');
  const startRef = useRef(startD);
  const d = pose.d;

  // ---- the museum: the exhibit in reach, the open placard, the directory, explored progress ----
  const [nearId, setNearId] = useState<string | null>(null);
  const [placard, setPlacard] = useState<string | null>(null);
  const [dirOpen, setDirOpen] = useState(false);
  const [explored, setExplored] = useState<string[]>(loadExplored);
  /** The exhibit just picked in the directory: its prompt pulses on arrival. */
  const [arriving, setArriving] = useState<string | null>(null);
  const inspect = useCallback((id: string) => {
    setDirOpen(false);
    setPlacard(id);
    setExplored((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  const inspectRef = useRef(inspect);
  inspectRef.current = inspect;
  useEffect(() => saveExplored(explored), [explored]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let scene: FirstPersonScene;
    try {
      scene = createFirstPersonScene(
        host,
        { ...plan.input, startD: startRef.current },
        {
          onTick: (s) => {
            startRef.current = s.d; // a re-created scene resumes where the gecko stands
            setPose(s);
            sound.setScrollSpeed(Math.min(1, s.speed / 18));
          },
          onAuto: setAuto,
          onFirstMove: () => setMoved(true),
          onView: setFirstPerson,
          onLock: setLocked,
          onContextLost: () => fallbackRef.current(),
          onNear: setNearId,
          onInspect: (id) => inspectRef.current(id),
          onReachEnd: () => setFarewell(true),
        },
      );
    } catch {
      fallbackRef.current();
      return;
    }
    sceneRef.current = scene;
    return () => {
      sceneRef.current = null;
      scene.dispose();
      sound.setScrollSpeed(0);
    };
  }, [plan]);

  useEffect(() => {
    if (!farewell) return;
    if (reducedMotion) {
      navigateRef.current('hub');
      return;
    }
    const id = window.setTimeout(() => navigateRef.current('hub'), FAREWELL_MS);
    return () => window.clearTimeout(id);
  }, [farewell, reducedMotion]);

  // The 2026 sign counts the live Solana RWA catalogue once it loads.
  const rwa = useRwaData();
  const rwaCount = rwa.data?.solanaCatalog?.totalCount ?? 0;
  useEffect(() => {
    sceneRef.current?.setLabel('today', todayLabel(t1, rwaCount));
  }, [rwaCount, plan, t1]);

  // ---- where the gecko stands ----
  const eraIdx = Math.max(0, plan.eras.findIndex((e) => d < e.d1));
  const era = world.eras[eraIdx] ?? world.eras[world.eras.length - 1];
  useEffect(() => {
    if (era) sound.setChapter(era.id);
  }, [era]);
  const ts = tsAt(d);
  const atToday = d >= TRAIL_LEN - 0.5;
  const isoDay = new Date(ts).toISOString().slice(0, 10);
  const price = atToday ? world.livePrice.usd : isoDay === world.ath.date ? world.ath.price : ts < firstDailyTs ? NaN : priceAt(ts);
  const date = atToday ? fmtDate(t1) : fmtDate(ts);

  // ---- the arrival banner: once per era crossing, 2.8 s ----
  const [banner, setBanner] = useState<{ n: number; kicker: string; sub: string } | null>(null);
  const bannerN = useRef(0);
  useEffect(() => {
    if (!era) return;
    const years = /\((\d{4}(?:–\d{2})?)\)|^(\d{4}(?:–\d{2})?)/.exec(ERA_CRYPTO_META[era.id].marketName);
    const year = years?.[1] ?? years?.[2] ?? String(new Date(era.startTs).getUTCFullYear());
    const title = BANNER_TITLE[era.id] ?? ERA_CRYPTO_META[era.id].shortLabel;
    const kicker = era.id === 'ice-age' && rwaCount > 0 ? `${year} · SOLANA 1.0 & ${rwaCount.toLocaleString('en-US')} RWAs` : `${year} · ${title.toUpperCase().replace('RWAS', 'RWAs')}`;
    bannerN.current += 1;
    setBanner({ n: bannerN.current, kicker, sub: eraSwing(world, era.startTs, era.endTs) ?? CHAPTER_CATALYSTS.launch.short });
    const id = window.setTimeout(() => setBanner(null), 2800);
    return () => window.clearTimeout(id);
    // The banner fires on an era change only; the RWA count may arrive later without re-firing it.
  }, [era]);

  /** The stop last glided to, while the gecko stays near it (a glide may frame a monument off-trail). */
  const [aimed, setAimed] = useState<number | null>(null);
  /** The stop you stand at: the one just glided to, else the latest passed in this era, else the era's first. */
  const stopHere = useMemo(() => {
    if (aimed !== null && Math.abs(d - (stopD[aimed] ?? -1e9)) < 26) return aimed;
    const inEra = stops.map((s, i) => ({ s, i })).filter(({ s }) => s.eraId === era?.id);
    const passed = (list: typeof inEra) => list.filter(({ i }) => stopD[i] <= d + 4);
    const mine = passed(inEra);
    if (mine.length) return mine[mine.length - 1].i;
    if (inEra.length) return inEra[0].i;
    const any = passed(stops.map((s, i) => ({ s, i })));
    return any.length ? any[any.length - 1].i : 0;
  }, [stops, stopD, era, d, aimed]);

  // ---- Learn more: the Chapter Data Board, controls paused while it is open ----
  const [boardOpen, setBoardOpen] = useState(false);
  const [boardStop, setBoardStop] = useState(0);
  const openBoard = () => {
    setBoardStop(stopHere);
    setBoardOpen(true);
  };
  const closeBoard = useCallback(() => setBoardOpen(false), []);

  // Any open panel pauses the walk (and releases pointer lock); the rings show what you've explored.
  const overlay = boardOpen || placard !== null || dirOpen;
  useEffect(() => sceneRef.current?.setPaused(overlay || farewell), [overlay, farewell, plan]);
  useEffect(() => sceneRef.current?.setVisited(explored), [explored, plan]);
  useEffect(() => {
    if (!arriving) return;
    const id = window.setTimeout(() => setArriving(null), 4000);
    return () => window.clearTimeout(id);
  }, [arriving]);
  const goExhibit = useCallback((id: string) => {
    setDirOpen(false);
    setArriving(id);
    sceneRef.current?.glideToExhibit(id);
  }, []);
  const stepPlacard = useCallback((dir: -1 | 1) => {
    setPlacard((cur) => {
      const i = cur ? EXHIBIT_INDEX.get(cur) ?? 0 : 0;
      const next = MUSEUM_EXHIBITS[clamp(i + dir, 0, MUSEUM_EXHIBITS.length - 1)];
      if (next.id === cur) return cur;
      setExplored((prev) => (prev.includes(next.id) ? prev : [...prev, next.id]));
      sceneRef.current?.glideToExhibit(next.id);
      return next.id;
    });
  }, []);
  const closePlacard = useCallback(() => setPlacard(null), []);

  // M toggles the directory; the placard owns Escape and the arrow keys while it is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (boardOpen || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (placard) {
        if (e.key === 'Escape') closePlacard();
        else if (e.key === 'ArrowLeft') stepPlacard(-1);
        else if (e.key === 'ArrowRight') stepPlacard(1);
        else return;
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape' && dirOpen) {
        e.preventDefault();
        setDirOpen(false);
      } else if (e.code === 'KeyM' && !typing && !e.repeat) {
        e.preventDefault();
        setDirOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [boardOpen, placard, dirOpen, closePlacard, stepPlacard]);
  const goStop = useCallback(
    (i: number) => {
      const idx = clamp(i, 0, stops.length - 1);
      setBoardStop(idx);
      setAimed(idx);
      sceneRef.current?.glideTo(stopD[idx] ?? 0);
    },
    [stops.length, stopD],
  );
  const goPin = (pin: Pin) => {
    setAimed(null);
    sceneRef.current?.glideTo(pin.d);
    setMapOpen(false);
  };

  const compact = useMedia('(max-width: 760px)');
  const coarse = useMedia('(pointer: coarse)');
  const touch = compact || coarse;
  const [mapOpen, setMapOpen] = useState(false);

  const nearEx = nearId !== null ? MUSEUM_EXHIBITS[EXHIBIT_INDEX.get(nearId) ?? -1] : undefined;
  const placardEx = placard !== null ? MUSEUM_EXHIBITS[EXHIBIT_INDEX.get(placard) ?? -1] : undefined;
  const meta = ERA_CRYPTO_META[era?.id ?? 'hadean'];
  const progress = (d / TRAIL_LEN) * 100;
  const camSwitch = (
    <div className="fp-view-switch fp-cam-switch" role="group" aria-label="Camera">
      <button type="button" aria-pressed={!firstPerson} onClick={(e) => { pointerBlur(e); sceneRef.current?.setFirstPerson(false); }} {...hudButton}>
        3rd
      </button>
      <button type="button" aria-pressed={firstPerson} onClick={(e) => { pointerBlur(e); sceneRef.current?.setFirstPerson(true); }} {...hudButton}>
        1st
      </button>
    </div>
  );

  return (
    <div className="fp-app">
      <div ref={hostRef} className="fp-stage" />
      {locked && <span className="fp-reticle" aria-hidden />}

      <header className="fp-top">
        <div className="fp-brand">
          <img src={markUrl} alt="" className="fp-brand-mark" />
          {!compact && (
            <span className="fp-brand-text">
              <span className="fp-brand-name">Origins</span>
              <span className="fp-brand-src">
                <Attribution variant="compact" />
              </span>
            </span>
          )}
        </div>
        <div className="fp-top-center">
          <ModeSwitch mode="solana" onNavigate={p.onNavigate} compact={compact} />
        </div>
        <div className="fp-top-right">
          {!compact && camSwitch}
          {p.controls(compact)}
        </div>
      </header>

      {banner && d < GATEWAY_APPROACH_D - 4 && (
        <div key={banner.n} className="fp-area-banner" aria-live="polite">
          <span className="fp-area-kicker">{banner.kicker}</span>
          <span className="fp-area-sub">{banner.sub}</span>
        </div>
      )}

      <div className="fp-side">
        <Minimap pins={plan.pins} pose={pose} open={mapOpen} compact={compact} onToggle={() => setMapOpen((o) => !o)} onPin={goPin} />
        <button
          type="button"
          className="fp-museum-btn"
          aria-haspopup="dialog"
          aria-expanded={dirOpen}
          onClick={(e) => {
            pointerBlur(e);
            setDirOpen((o) => !o);
          }}
          {...hudButton}
        >
          Museum · {explored.length}/{MUSEUM_EXHIBITS.length}
          {!touch && <kbd>M</kbd>}
        </button>
        {compact && camSwitch}
      </div>

      <div className="fp-readout">
        <span className="fp-readout-era">{meta.marketName}</span>
        <span className="fp-readout-meta">
          {date} · SOL {Number.isFinite(price) ? fmtUsd(price) : '—'}
        </span>
      </div>

      {nearEx && !overlay && (
        <button
          key={nearEx.id}
          type="button"
          className={`fp-inspect${arriving === nearEx.id ? ' is-arriving' : ''}`}
          style={{ '--accent': nearEx.accentColor } as CSSProperties}
          onClick={(e) => {
            pointerBlur(e);
            inspect(nearEx.id);
          }}
          {...hudButton}
        >
          {touch ? (
            <span className="fp-inspect-key" aria-hidden>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
            </span>
          ) : (
            <>
              <span className="fp-inspect-press">Press</span>
              <kbd className="fp-inspect-key">E</kbd>
              <span className="fp-inspect-sep" aria-hidden>·</span>
            </>
          )}
          <span className="fp-inspect-text">Inspect {touch ? nearEx.shortLabel : promptName(nearEx)}</span>
        </button>
      )}

      <p className={`fp-hint${moved || nearEx ? ' is-gone' : ''}`} aria-hidden={moved || !!nearEx}>
        {touch ? 'Left stick move · Drag look · Jump' : 'WASD move · Space jump · Shift sprint · Drag look · Scroll zoom'}
      </p>

      <footer className="fp-bottom">
        <nav className="fp-trail" aria-label="Solana’s life milestones">
          <div className="fp-trail-rail">
            <span className="fp-trail-track" aria-hidden>
              <span className="fp-trail-fill" style={{ width: `${progress}%` }} />
            </span>
            {stops.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className={`fp-pip${stopD[i] <= d + 0.5 ? ' is-passed' : ''}${i === stopHere ? ' is-here' : ''}`}
                style={{ left: `${(stopD[i] / TRAIL_LEN) * 100}%` }}
                aria-label={`Go to ${s.name} (${ERA_CRYPTO_META[s.eraId].marketName})`}
                onClick={(e) => {
                  pointerBlur(e);
                  goStop(i);
                }}
                {...hudButton}
              >
                <span className="fp-pip-tip" aria-hidden>
                  <strong>{s.name}</strong>
                  {ERA_CRYPTO_META[s.eraId].marketName}
                </span>
              </button>
            ))}
          </div>
        </nav>

        <div className="fp-bottom-row">
          {touch && <Thumbstick scene={sceneRef} />}
          <div className="fp-actions">
            <button
              type="button"
              className={`fp-auto${auto ? ' is-on' : ''}`}
              aria-pressed={auto}
              onClick={(e) => {
                pointerBlur(e);
                sceneRef.current?.toggleAuto();
              }}
              {...hudButton}
            >
              {auto ? 'Stop glide' : 'Auto-glide'}
              {!touch && <kbd>G</kbd>}
            </button>
            <button
              type="button"
              className="fp-learn"
              onClick={(e) => {
                pointerBlur(e);
                openBoard();
              }}
              {...hudButton}
            >
              Learn more
            </button>
          </div>
          {touch && (
            <button
              type="button"
              className="fp-jump"
              aria-label="Jump"
              onPointerDown={(e) => {
                e.preventDefault();
                sceneRef.current?.jump();
              }}
              onContextMenu={(e) => e.preventDefault()}
              {...hudButton}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V6M6 11l6-6 6 6" />
              </svg>
            </button>
          )}
        </div>
      </footer>

      {p.renderBoard(boardStop, boardOpen, closeBoard, goStop)}

      {placardEx && <MuseumPlacard key={placardEx.id} exhibit={placardEx} world={world} onStep={stepPlacard} onClose={closePlacard} />}
      {dirOpen && <MuseumDirectory explored={explored} touch={touch} onPick={goExhibit} onClose={() => setDirOpen(false)} />}
      {farewell && !reducedMotion && (
        <div className="fp-farewell" role="status" style={{ animationDuration: `${FAREWELL_MS}ms` }}>
          <span>That’s been Solana. So far.</span>
        </div>
      )}
    </div>
  );
}

const tweetDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const tweetTime = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true });
const tweetCount = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const exactTweetCount = new Intl.NumberFormat('en-US');
const tweetActions = [
  { key: 'replies', label: 'replies', path: 'M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.488 0 8.129 3.636 8.129 8.125 0 2.912-1.561 5.6-4.087 7.045l-8.91 5.13v-4.315C5.071 17.693 1.751 14.237 1.751 10zm8.005-6a6 6 0 0 0 0 12h1.498v2.84l5.913-3.403a6.123 6.123 0 0 0-3.045-11.437H9.756z' },
  { key: 'reposts', label: 'reposts', path: 'M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16a2 2 0 0 0 2 2H13v2H7.5a4 4 0 0 1-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5a4 4 0 0 1 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8a2 2 0 0 0-2-2z' },
  { key: 'likes', label: 'likes', path: 'M16.697 5.5c-1.581-.158-3.13.537-3.855 1.798L12 8.765l-.842-1.467C10.433 6.037 8.884 5.342 7.303 5.5c-1.55.155-3.013 1.113-3.32 3.185-.324 2.176.876 4.34 2.682 6.252C8.407 16.782 10.563 18.26 12 19.147c1.437-.888 3.593-2.365 5.335-4.21 1.806-1.913 3.006-4.076 2.682-6.252-.307-2.072-1.77-3.03-3.32-3.185zm2.09 10.81c-2.13 2.256-4.756 3.968-6.264 4.876l-.523.315-.523-.315c-1.508-.908-4.134-2.62-6.264-4.876-2.102-2.225-3.59-4.845-3.208-7.918.464-3.122 2.784-4.65 5.1-4.881 1.79-.18 3.652.399 4.895 1.678 1.243-1.279 3.105-1.857 4.895-1.678 2.316.231 4.636 1.759 5.1 4.881.382 3.073-1.106 5.693-3.208 7.918z' },
] as const;

function TweetAvatar({ tweet, small = false }: { tweet: MuseumTweet; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const size = small ? 20 : 42;
  const initials = tweet.author.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase();

  return (
    <span className="fp-tweet-avatar" aria-hidden="true">
      {failed ? initials : (
        <img src={`/avatars/${tweet.handle}.jpg`} alt="" width={size} height={size} onError={() => setFailed(true)} />
      )}
    </span>
  );
}

function TweetName({ tweet }: { tweet: MuseumTweet }) {
  return (
    <span className="fp-tweet-name">
      <strong>{tweet.author}</strong>
      {tweet.verification && (
        <svg className={`fp-tweet-verified is-${tweet.verification}`} viewBox="0 0 24 24" role="img" aria-label={`Verified ${tweet.verification}`}>
          <path fill="currentColor" d="M22.25 12l-2.27-2.6.32-3.43-3.37-.77-1.77-2.95L12 3.6 8.84 2.25 7.07 5.2l-3.37.77.32 3.43L1.75 12l2.27 2.6-.32 3.43 3.37.77 1.77 2.95L12 20.4l3.16 1.35 1.77-2.95 3.37-.77-.32-3.43L22.25 12z" />
          <path fill="#15202b" d="M10.75 15.54l-3.1-3.1 1.41-1.42 1.69 1.68 4.19-4.19 1.41 1.42z" />
        </svg>
      )}
    </span>
  );
}

function TweetText({ text }: { text: string }) {
  // Keep links together so a fragment in a URL does not become a hashtag.
  return text.split(/(https?:\/\/[^\s]+|(?<![\p{L}\p{N}_])(?:@[a-z0-9_]+|\$[a-z][a-z0-9]*|#[\p{L}\p{N}_]+))/iu).map((part, index) => (
    index % 2 ? <span key={index} className="fp-tweet-accent">{part}</span> : part
  ));
}

function TweetCard({ tweet }: { tweet: Extract<ExhibitProof, { kind: 'tweet' }> }) {
  const followUp = tweet.followUpQuote;
  const date = new Date(tweet.createdAt);
  return (
    <article className="fp-tweet" aria-label={`X post by ${tweet.author}`}>
      <header className="fp-tweet-header">
        <TweetAvatar tweet={tweet} />
        <div className="fp-tweet-author">
          <TweetName tweet={tweet} />
          <span className="fp-tweet-handle">@{tweet.handle}</span>
        </div>
        <a className="fp-tweet-logo" href={tweet.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label="View original post on X">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
            <path d="M17.3 3H21l-8 9.1L22.4 21H16l-5-6.4L5.4 21H1.7l7.5-8.6L.6 3h6.6l4.7 6.1L17.3 3ZM16.1 19.4h1.8L6.3 4.5H4.4l11.7 14.9Z" />
          </svg>
        </a>
      </header>
      {tweet.replyingTo && (
        <p className="fp-tweet-replying">Replying to <span className="fp-tweet-accent">@{tweet.replyingTo}</span></p>
      )}
      <p className="fp-tweet-body"><TweetText text={tweet.quote} /></p>
      {followUp && (
        <a className="fp-tweet-quote" href={followUp.sourceUrl} target="_blank" rel="noopener noreferrer">
          <span className="fp-tweet-quote-header">
            <TweetAvatar tweet={followUp} small />
            <TweetName tweet={followUp} />
            <span className="fp-tweet-handle">@{followUp.handle} · <time dateTime={followUp.createdAt}>{tweetDate.format(new Date(followUp.createdAt))}</time></span>
          </span>
          <span className="fp-tweet-body"><TweetText text={followUp.quote} /></span>
        </a>
      )}
      <time className="fp-tweet-time" dateTime={tweet.createdAt}>{tweetTime.format(date)} · {tweetDate.format(date)} · UTC</time>
      <footer className="fp-tweet-actions">
        {tweetActions.map(({ key, label, path }) => {
          const count = tweet.engagement[key];
          const description = `${exactTweetCount.format(count)} ${label}`;
          return (
            <span key={key} role="img" aria-label={description} title={description}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
              {tweetCount.format(count)}
            </span>
          );
        })}
        <a className="fp-tweet-open" href={tweet.sourceUrl} target="_blank" rel="noopener noreferrer">Open on X <span aria-hidden="true">↗</span></a>
      </footer>
    </article>
  );
}

function ProofSources({ sources }: { sources: ExhibitProof['relatedSources'] }) {
  if (!sources?.length) return null;
  return (
    <details className="fp-proof-sources">
      <summary>Related sources</summary>
      <ul>
        {sources.map(({ label, url }) => (
          <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a></li>
        ))}
      </ul>
    </details>
  );
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden="true">↗</span></a>;
}

function ArtifactSource({ proof, label }: { proof: ExhibitProof; label?: string }) {
  return <SourceLink href={proof.sourceUrl}>{label ?? (proof.kind === 'tweet' ? 'View the original post' : proof.sourceLabel)}</SourceLink>;
}

function FinalityComparison() {
  const finality = [
    { protocol: 'TowerBFT', seconds: 12.8, label: '12.8 s' },
    { protocol: 'Alpenglow', seconds: 0.15, label: '~150 ms target' },
  ];
  return (
    <dl className="fp-finality">
      {finality.map(({ protocol, seconds, label }) => (
        <div key={protocol}>
          <dt>{protocol}</dt><dd>{label}</dd>
          <svg viewBox="0 0 12800 4" preserveAspectRatio="none" aria-hidden="true">
            <rect width="12800" height="4" className="fp-finality-track" />
            <rect width={seconds * 1000} height="4" className="fp-finality-fill" />
          </svg>
        </div>
      ))}
    </dl>
  );
}

const cultureTitles = {
  auction: 'Auction Flip Receipt',
  airdrop: 'Christmas Airdrop Split',
  dragon: 'Breakpoint Stage Poster',
  mint: 'Mint Sellout Ticket',
  summit: 'Summit Stamp',
};

function CultureArtifact({ artifact, proof }: { artifact: Extract<MuseumArtifact, { style: 'culture' }>; proof: ExhibitProof }) {
  const { edition, sourceLabel } = artifact;
  return (
    <section className={`fp-artifact fp-culture fp-culture--${edition}`} aria-label={cultureTitles[edition]}>
      {edition === 'auction' && <>
        <h3>{cultureTitles.auction}</h3>
        <div className="fp-auction-prices">
          <div><strong>$599</strong><span>Retail</span></div>
          <span aria-hidden="true">→</span>
          <div><strong>$5,000</strong><span>eBay</span></div>
          <span className="fp-auction-ratio">8.3× retail</span>
        </div>
        <p className="fp-auction-strip"><strong>30,000,000 $BONK</strong> airdrop inside</p>
      </>}
      {edition === 'airdrop' && <>
        <h3>{cultureTitles.airdrop}</h3>
        <div className="fp-bonk-split">
          <div><strong>50%</strong> Community airdrop</div>
          <div className="fp-bonk-bar" aria-hidden="true"><span /></div>
          <p>Devs · Artists · NFT Holders · OpenBook</p>
        </div>
      </>}
      {edition === 'dragon' && <>
        <div className="fp-dragon-poster">
          <div>
            <blockquote>“{proof.quote}”</blockquote>
            <p>Breakpoint Amsterdam · Oct 31, 2023</p>
          </div>
          <svg viewBox="0 0 120 114" className="fp-dragon-emblem" aria-hidden="true">
            <circle cx="63" cy="55" r="44" fill="#e4da6c" />
            <path d="m27 70 13-24-9-23 27 12 18-8 7-17 7 20 12 21 12 2-3 19-23 6-12 17-19-2-15 10 1-20-24 5Z" fill="#17352f" stroke="#17352f" strokeWidth="4" strokeLinejoin="round" />
            <path d="m44 35 11 10-13 15m19 28 12-16-9-9m23-14 7 4-9 2Z" fill="none" stroke="#e4da6c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="103" cy="57" r="2" fill="#e4da6c" />
          </svg>
        </div>
      </>}
      {edition === 'mint' && <>
        <h3>{cultureTitles.mint}</h3>
        <div className="fp-mint-ticket">
          <div><strong>10,000 Apes</strong><span>Minted · Aug 2021</span></div>
          <div><strong>8 minutes</strong><span>Time to sellout</span></div>
        </div>
      </>}
      {edition === 'summit' && <>
        <h3>{cultureTitles.summit}</h3>
        <div className="fp-summit-stamp">
          <div><strong>$293.31</strong><span>Intraday ATH · Jan 19, 2025</span></div>
          <svg viewBox="0 0 148 72" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M2 66 36 33l17 11L95 5l51 61ZM71 28l15 5 10-10 15 14 9-6M95 5v12h24l-8-6 8-6Z" />
            <path d="M60 66 95 41l30 25M17 65l20-20 13 10" opacity=".6" />
          </svg>
        </div>
      </>}
      <footer className="fp-artifact-source"><ArtifactSource proof={proof} label={sourceLabel} /></footer>
    </section>
  );
}

function ExhibitArtifact({ exhibit }: { exhibit: MuseumExhibit }) {
  const { artifact, proof } = exhibit;
  if (!artifact) return proof.kind === 'tweet' ? <div className="fp-tweet-proof"><TweetCard tweet={proof} /></div> : null;

  switch (artifact.style) {
    case 'terminal':
      return (
        <section className="fp-artifact fp-terminal" aria-label="Protocol receipt">
          <h3 className="fp-terminal-status"><span aria-hidden="true" />{artifact.status}</h3>
          {'finalityComparison' in artifact ? <FinalityComparison /> : (
            <dl className="fp-terminal-rows">
              {artifact.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
          <footer className="fp-artifact-source">
            <span>{proof.kind === 'tweet' ? proof.author : proof.proofTag}</span>
            <ArtifactSource proof={proof} label={artifact.sourceLabel} />
          </footer>
        </section>
      );
    case 'builder':
      return (
        <section className="fp-artifact fp-dossier" aria-label="Builder dossier">
          <header>
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path d="M3 25 21 7h24L27 25Zm0 16 18-18h24L27 41Z" fill="currentColor" />
              <path d="m3 25 18-18m6 34 18-18" stroke="currentColor" strokeWidth="2" />
              <path d="M15 24 32 7M15 40l18-18" stroke="#172822" strokeWidth="2" />
            </svg>
            <h3>Builder Dossier</h3>
          </header>
          <dl className="fp-builder-roster">
            {artifact.roster.map(([name, role]) => <div key={name}><dt>{name}</dt><dd>{role}</dd></div>)}
          </dl>
          <footer className="fp-artifact-source">
            {proof.kind !== 'tweet' && <span>{proof.timestamp}</span>}
            <ArtifactSource proof={proof} />
          </footer>
        </section>
      );
    case 'culture':
      return <CultureArtifact artifact={artifact} proof={proof} />;
    case 'wire':
      return (
        <section className="fp-artifact fp-wire" aria-label="Financial wire dispatch">
          <div className="fp-wire-record"><span>{artifact.dateline}</span><span>{artifact.publisher}</span><span>{artifact.record}</span></div>
          <h3>{artifact.headline}</h3>
          <blockquote>{artifact.excerpt}</blockquote>
          <footer className="fp-artifact-source">
            {artifact.source ? <SourceLink href={artifact.source.url}>{artifact.source.label}</SourceLink> : <ArtifactSource proof={proof} />}
          </footer>
        </section>
      );
  }
}

const priceChange = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const DAY_MS = 86_400_000;
const SPARKLINE_HEIGHT = 54;

function ExhibitPriceReceipt({ date, world }: { date: string; world: WorldData }) {
  const eventDay = tsOf(date);
  const start = eventDay - 30 * DAY_MS;
  const end = eventDay + 60 * DAY_MS;
  // Filter by sample time first, with one extra day for the next-midnight UTC close.
  const samples = world.daily
    .filter(({ ts, price }) => ts >= start && ts <= end + DAY_MS && Number.isFinite(price) && price > 0)
    .map((point) => ({ day: tsOf(effectiveCloseDate(point)), price: point.price, isClose: point.ts % DAY_MS === 0 }))
    .filter(({ day }) => day >= start && day <= end);
  const close = samples.find((sample) => sample.day === eventDay && sample.isClose);
  const last = samples.at(-1);
  const elapsed = last ? (last.day - eventDay) / DAY_MS : 0;
  const comparison = elapsed > 0 ? last : undefined;
  const change = close && comparison ? comparison.price / close.price - 1 : null;
  const prices = samples.map(({ price }) => price);
  const low = Math.min(...prices);
  const range = Math.max(...prices) - low;
  const x = (day: number) => (100 * (day - start)) / (end - start);
  const y = (price: number) => range > 0 ? 48 - (42 * (price - low)) / range : SPARKLINE_HEIGHT / 2;
  const line = samples.map(({ day, price }, index) => `${index === 0 ? 'M' : 'L'}${x(day).toFixed(2)},${y(price).toFixed(2)}`).join(' ');
  const first = samples[0];
  const moveLabel = comparison ? `${elapsed}d move${comparison.isClose ? '' : ' so far'}` : '60d move';

  return (
    <section className="fp-price-proof" aria-label="CoinGecko SOL price receipt">
      <div className="fp-price-proof-values">
        <div>
          <span>SOL that day</span>
          <strong>{close ? fmtUsd(close.price) : date < world.firstMarketDate ? 'Pre-market' : 'Close unavailable'}</strong>
        </div>
        <div>
          <span>{comparison && !close ? `SOL after ${elapsed}d` : moveLabel}</span>
          <strong>{comparison ? fmtUsd(comparison.price) : 'Unavailable'}{change !== null && <small>({priceChange.format(change)})</small>}</strong>
        </div>
      </div>
      {first && last ? (
        <div className="fp-price-sparkline">
          <svg viewBox={`0 0 100 ${SPARKLINE_HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={`Daily SOL price from ${fmtDate(first.day)} to ${fmtDate(last.day)}`}>
            <path className="fp-price-spark-area" d={`${line} L${x(last.day)},${SPARKLINE_HEIGHT} H${x(first.day)} Z`} />
            <path className="fp-price-spark-line" d={line} vectorEffect="non-scaling-stroke" />
          </svg>
          {close && <span className="fp-price-spark-dot" aria-hidden="true" style={{ left: `${x(close.day)}%`, top: y(close.price) }} />}
        </div>
      ) : <p className="fp-price-spark-empty">{date < world.firstMarketDate ? 'SOL had no tracked market in this window.' : 'Daily prices unavailable in this window.'}</p>}
      <div className="fp-price-proof-meta">
        <time dateTime={date}>{fmtDateStr(date)}{close && ' · UTC close'}</time>
        <span>CoinGecko Pro</span>
      </div>
    </section>
  );
}

function MuseumPlacard({ exhibit, world, onStep, onClose }: { exhibit: MuseumExhibit; world: WorldData; onStep: (dir: -1 | 1) => void; onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const i = EXHIBIT_INDEX.get(exhibit.id) ?? 0;
  const last = MUSEUM_EXHIBITS.length - 1;
  useEffect(() => cardRef.current?.focus({ preventScroll: true }), [exhibit.id]);
  return (
    <div
      className="fp-museum-scrim"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={cardRef}
        className="fp-placard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fp-placard-title"
        tabIndex={-1}
        style={{ '--accent': exhibit.accentColor } as CSSProperties}
      >
        <div key={exhibit.id} className="fp-placard-scroll" tabIndex={0} aria-label="Exhibit details" role="region">
          <div className="fp-placard-meta">
            <span className={`fp-badge is-${exhibit.category}`}>{CATEGORY_LABEL[exhibit.category]}</span>
            <span className="fp-placard-date">{exhibit.date}</span>
            <span className="fp-placard-count">
              {i + 1} / {MUSEUM_EXHIBITS.length}
            </span>
          </div>
          <h2 id="fp-placard-title" className="fp-placard-title">
            {exhibit.placardTitle ?? exhibit.title}
          </h2>
          <ExhibitArtifact exhibit={exhibit} />
          <div className="fp-placard-reading">
            <ExhibitPriceReceipt date={exhibit.exactDateIso} world={world} />
            <p className="fp-placard-story">{exhibit.story}</p>
            {exhibit.artifact && exhibit.proof.kind === 'tweet' && (
              <details className="fp-proof-sources fp-original-post">
                <summary>Original X post · {exhibit.proof.author}</summary>
                <TweetCard tweet={exhibit.proof} />
              </details>
            )}
            <ProofSources sources={exhibit.proof.relatedSources} />
          </div>
        </div>
        <footer className="fp-placard-foot">
          <button type="button" className="fp-placard-step" disabled={i === 0} onClick={() => onStep(-1)}>
            ← Prev Exhibit
          </button>
          <button type="button" className="fp-placard-back" onClick={onClose}>
            Back to world <kbd>Esc</kbd>
          </button>
          <button type="button" className="fp-placard-step" disabled={i === last} onClick={() => onStep(1)}>
            Next Exhibit →
          </button>
        </footer>
      </div>
    </div>
  );
}

type DirFilter = 'all' | MuseumCategory;
const DIR_FILTERS: Array<{ key: DirFilter; label: string }> = [
  { key: 'all', label: `All (${MUSEUM_EXHIBITS.length})` },
  { key: 'catalyst', label: 'Catalysts' },
  { key: 'builder', label: 'Builders' },
  { key: 'lore', label: 'CT Lore' },
  { key: 'milestone', label: 'Milestones' },
];
const searchText = (e: MuseumExhibit) => [e.title, e.shortLabel, e.headline, e.date, CATEGORY_LABEL[e.category], ...e.keyPlayers].join(' ').toLowerCase();
const SEARCH_INDEX = MUSEUM_EXHIBITS.map(searchText);

/** The Museum Directory: progress, search, category pills and every exhibit by era. */
function MuseumDirectory({ explored, touch, onPick, onClose }: { explored: string[]; touch: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const [filter, setFilter] = useState<DirFilter>('all');
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A phone keyboard would cover the list, so only the desktop focuses search.
    if (touch) panelRef.current?.focus({ preventScroll: true });
    else searchRef.current?.focus({ preventScroll: true });
  }, [touch]);
  const done = new Set(explored);
  const q = query.trim().toLowerCase();
  const list = MUSEUM_EXHIBITS.filter((e, i) => (filter === 'all' || e.category === filter) && (!q || SEARCH_INDEX[i].includes(q)));
  const total = MUSEUM_EXHIBITS.length;
  return (
    <div
      className="fp-museum-scrim is-dir"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className="fp-dir" role="dialog" aria-modal="true" aria-labelledby="fp-dir-title" tabIndex={-1}>
        <header className="fp-dir-head">
          <h2 id="fp-dir-title">Solana Museum</h2>
          <button type="button" className="fp-dir-close" aria-label="Close museum directory" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="fp-dir-progress">
          <span>
            Explored <strong>{explored.length}</strong> / {total} exhibits
          </span>
          <span className="fp-dir-bar" aria-hidden>
            <span style={{ width: `${(explored.length / total) * 100}%` }} />
          </span>
        </div>
        <input
          ref={searchRef}
          className="fp-dir-search"
          type="search"
          placeholder="Search exhibits, people, projects"
          aria-label="Search exhibits"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="fp-dir-filters" role="group" aria-label="Filter by category">
          {DIR_FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        <ol className="fp-dir-list">
          {list.map((e, k) => {
            const i = EXHIBIT_INDEX.get(e.id) ?? 0;
            const eraHead = k === 0 || list[k - 1].eraIndex !== e.eraIndex;
            return (
              <li key={e.id}>
                {eraHead && <span className="fp-dir-era">{MUSEUM_ERAS[e.eraIndex]}</span>}
                <button type="button" className="fp-dir-row" style={{ '--accent': e.accentColor } as CSSProperties} onClick={() => onPick(e.id)}>
                  <span className={`fp-dir-num${done.has(e.id) ? ' is-done' : ''}`} aria-label={done.has(e.id) ? 'Explored' : undefined}>
                    {done.has(e.id) ? '✓' : i + 1}
                  </span>
                  <span className="fp-dir-text">
                    <span className="fp-dir-name">{e.title}</span>
                    <span className="fp-dir-sub">
                      {e.date} · {CATEGORY_LABEL[e.category]}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {list.length === 0 && <p className="fp-dir-empty">No exhibits match “{query.trim()}”.</p>}
      </div>
    </div>
  );
}

/** The frosted radar: valley, trail, landmark pins, the gecko and its view cone. */
function Minimap({ pins, pose, open, compact, onToggle, onPin }: { pins: Pin[]; pose: ScenePose; open: boolean; compact: boolean; onToggle: () => void; onPin: (p: Pin) => void }) {
  // On a phone the map is a compact glance; a tap opens it large enough to pick a landmark.
  const interactive = !compact || open;
  const gx = mapX(pose.x);
  const gy = mapY(pose.d);
  return (
    <div className={`fp-minimap${open ? ' is-open' : ''}`}>
      <svg viewBox={`0 0 ${MAP} ${MAP}`} aria-hidden className="fp-minimap-svg">
        <polygon points={VALLEY} className="fp-map-valley" />
        <polyline points={TRAIL_ALL} className="fp-map-trail" />
        {pose.d > 1 && <polyline points={trailPoints(0, pose.d)} className="fp-map-passed" />}
        <g className="fp-map-me" style={{ transform: `translate(${gx}px, ${gy}px) rotate(${(-pose.yaw * 180) / Math.PI}deg)` }}>
          <path d="M0 0 L-10 -24 A26 26 0 0 1 10 -24 Z" className="fp-map-cone" />
          <circle r="4.2" className="fp-map-dot" />
        </g>
      </svg>
      {compact && !open && <button type="button" className="fp-minimap-open" aria-label="Open map" onClick={onToggle} />}
      {pins.map((pin) => (
        <button
          key={pin.key}
          type="button"
          className="fp-map-pin"
          style={{ left: `${(mapX(trailCenterX(pin.d)) / MAP) * 100}%`, top: `${(mapY(pin.d) / MAP) * 100}%` }}
          aria-label={`Fly to ${pin.name}`}
          tabIndex={interactive ? 0 : -1}
          disabled={!interactive}
          onClick={(e) => {
            pointerBlur(e);
            onPin(pin);
          }}
          {...hudButton}
        >
          <span className="fp-map-pin-tip" aria-hidden>
            {pin.name}
          </span>
        </button>
      ))}
      {compact && open && (
        <button type="button" className="fp-minimap-close" aria-label="Close map" onClick={onToggle}>
          ×
        </button>
      )}
    </div>
  );
}

/** A left-thumb analog stick: drag anywhere in the ring for full 360° speed control. */
function Thumbstick({ scene }: { scene: { current: FirstPersonScene | null } }) {
  const ringRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 44;
  const update = (e: ReactPointerEvent<HTMLDivElement>) => {
    const ring = ringRef.current;
    if (!ring) return;
    const b = ring.getBoundingClientRect();
    let x = e.clientX - (b.left + b.width / 2);
    let y = e.clientY - (b.top + b.height / 2);
    const n = Math.hypot(x, y);
    if (n > R) {
      x = (x / n) * R;
      y = (y / n) * R;
    }
    setKnob({ x, y });
    scene.current?.setStick({ x: x / R, y: -y / R });
  };
  const release = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    scene.current?.setStick({ x: 0, y: 0 });
  };
  return (
    <div
      ref={ringRef}
      className={`fp-stick${active.current !== null ? ' is-active' : ''}`}
      role="application"
      aria-label="Move stick"
      onPointerDown={(e) => {
        e.preventDefault();
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === active.current) update(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="fp-stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

/** "$13.66 → $259.96": the chapter's opening price and its biggest swing (peak, or trough in a crash). */
function eraSwing(world: WorldData, startTs: number, endTs: number): string | null {
  const days = world.daily.filter((x) => x.ts >= startTs && x.ts <= endTs && x.price > 0);
  if (!days.length) return null;
  const open = days[0].price;
  let hi = days[0];
  let lo = days[0];
  for (const x of days) {
    if (x.price > hi.price) hi = x;
    if (x.price < lo.price) lo = x;
  }
  const to = hi.price / open >= open / lo.price ? hi.price : lo.price;
  return `${fmtUsd(open)} → ${fmtUsd(to)}`;
}

/** "2026 · SOLANA 1.0 & 2,701 RWAs" once the live catalogue count is known. */
function todayLabel(latestTs: number, rwaCount: number): string {
  const year = new Date(latestTs).getUTCFullYear();
  return rwaCount > 0 ? `${year} · SOLANA 1.0 & ${rwaCount.toLocaleString('en-US')} RWAs` : `${year} · SOLANA 1.0 TODAY`;
}
