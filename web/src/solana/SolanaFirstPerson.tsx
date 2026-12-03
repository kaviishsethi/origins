// Origins SolanaFirstPerson — Solana's life as a first-person walk (lazy-loaded with Three.js).
//
// Walk the real price ridge from Genesis (Mar 2020) to today with WASD / arrows, drag to look, Space
// to auto-walk, or the touch pad on a phone. The HUD stays minimal: the top bar (brand, All Worlds,
// 3D | 2D and sound), one live readout, a clickable milestone trail, and one Learn more button that
// opens the Chapter Data Board for the stop you stand at. Nothing else pops over the world.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { EraId } from '../../../shared/eras.ts';
import type { WorldData } from '../../../shared/types.ts';
import { buildPriceSampler, fmtDate, fmtUsd } from '../world/terrain.ts';
import { CHAPTER_CATALYSTS, ERA_CRYPTO_META, catalystFor } from '../world/cryptoMeta.ts';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { useRwaData } from '../lab/useExtinctionLab.ts';
import {
  TRAIL_LEN,
  buildTrailHeights,
  createFirstPersonScene,
  type Beacon,
  type FirstPersonScene,
  type Landmark,
  type SceneInput,
  type TrailEra,
} from './firstPersonScene.ts';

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

const BEACON_COLORS = { teal: '#4fd1a5', sky: '#6ea8fe', gold: '#f4b942', coral: '#f07167' } as const;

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

/** Blur a button after a pointer click, so Space keeps meaning auto-walk instead of re-pressing it. */
const pointerBlur = (e: ReactMouseEvent<HTMLElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
};
/** Space on these buttons is the walk's own key, never a button press. */
const spaceIsWalk = (e: ReactKeyboardEvent) => {
  if (e.key === ' ') e.preventDefault();
};

export function SolanaFirstPerson(p: SolanaFirstPersonProps) {
  const { world, stops } = p;
  const t0 = tsOf(world.genesisDate);
  const t1 = world.daily.length ? world.daily[world.daily.length - 1].ts : t0 + 1;
  const firstDailyTs = world.daily[0]?.ts ?? t0;
  const dOf = useCallback((ts: number) => clamp(((ts - t0) / (t1 - t0)) * TRAIL_LEN, 0, TRAIL_LEN), [t0, t1]);
  const tsAt = useCallback((d: number) => t0 + (d / TRAIL_LEN) * (t1 - t0), [t0, t1]);
  const priceAt = useMemo(() => buildPriceSampler(world.daily), [world.daily]);

  // ---- the world plan: trail heights, eras, monuments and beacons, all from the live data ----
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
    const beacons: Beacon[] = [];
    const launch = CHAPTER_CATALYSTS.launch;
    landmarks.push({ key: 'genesis', kind: 'genesis', d: 18, span: [-40, 34], label: `${monYear(t0)} · ${launch.short.toUpperCase()}` });

    const summer = span('cambrian');
    if (summer) {
      const c = CHAPTER_CATALYSTS.summer;
      const d = clamp(c.eventDate ? dOf(tsOf(c.eventDate)) : (summer[0] + summer[1]) / 2, summer[0] + 10, summer[1] - 10);
      landmarks.push({ key: 'summer', kind: 'summer', d, span: summer, label: `${titleWhen(c.title)} · ${c.short.toUpperCase()}` });
      const w = summer[1] - summer[0];
      beacons.push({ d: summer[0] + w * 0.32, x: -10, ticker: '$RAY', color: BEACON_COLORS.teal });
      beacons.push({ d: summer[0] + w * 0.62, x: 10, ticker: '$ORCA', color: BEACON_COLORS.sky });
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
    });

    const revival = span('mammals');
    if (revival) {
      const c = CHAPTER_CATALYSTS.revival;
      const s: [number, number] = [revival[0] + 12, revival[1] - 12];
      landmarks.push({ key: 'revival', kind: 'revival', d: (s[0] + s[1]) / 2, span: s, label: c.title.replace(': ', ' · ').toUpperCase() });
      const w = s[1] - s[0];
      beacons.push({ d: s[0] + w * 0.22, x: -10, ticker: '$BONK', color: BEACON_COLORS.gold });
      beacons.push({ d: s[0] + w * 0.5, x: 10, ticker: '$JUP', color: BEACON_COLORS.teal });
      beacons.push({ d: s[0] + w * 0.78, x: -10, ticker: '$WIF', color: BEACON_COLORS.coral });
    }

    // The summit spire stands on the ATH day, the top of the smoothed ridge.
    landmarks.push({ key: 'summit', kind: 'summit', d: dOf(tsOf(world.ath.date)), label: `${monYear(tsOf(world.ath.date))} · ALL-TIME HIGH · ${fmtUsd(world.ath.price)}` });

    // Today's sign hangs just past the end of the trail, over the road ahead.
    landmarks.push({ key: 'today', kind: 'today', d: TRAIL_LEN + 40, span: [TRAIL_LEN - 70, TRAIL_LEN + 60], label: todayLabel(t1, 0) });

    const input: Omit<SceneInput, 'startD'> = { heights, eras, landmarks, beacons };
    return { input, eras };
  }, [world, dOf, tsAt, priceAt, firstDailyTs, t0, t1]);

  const stopD = useMemo(() => stops.map((s) => dOf(s.ts)), [stops, dOf]);
  const startD = p.startStop !== null && stopD[p.startStop] !== undefined ? stopD[p.startStop] : 0;

  // ---- the scene ----
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<FirstPersonScene | null>(null);
  const fallbackRef = useRef(p.onFallback);
  fallbackRef.current = p.onFallback;
  const [d, setD] = useState(startD);
  const [auto, setAuto] = useState(false);
  const [moved, setMoved] = useState(false);
  const startRef = useRef(startD);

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
            startRef.current = s.d; // a re-created scene resumes where the walker stands
            setD(s.d);
            sound.setScrollSpeed(Math.min(1, s.speed / 18));
          },
          onAuto: setAuto,
          onFirstMove: () => setMoved(true),
          onContextLost: () => fallbackRef.current(),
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

  // The 2026 sign counts the live Solana RWA catalogue once it loads.
  const rwa = useRwaData();
  const rwaCount = rwa.data?.solanaCatalog?.totalCount ?? 0;
  useEffect(() => {
    sceneRef.current?.setLabel('today', todayLabel(t1, rwaCount));
  }, [rwaCount, plan, t1]);

  // ---- where the walker stands ----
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

  /** The stop last glided to, while the walker stays near it (a glide may stand back to face a monument). */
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

  // ---- Learn more: the Chapter Data Board, movement paused while it is open ----
  const [boardOpen, setBoardOpen] = useState(false);
  const [boardStop, setBoardStop] = useState(0);
  const openBoard = () => {
    setBoardStop(stopHere);
    setBoardOpen(true);
    sceneRef.current?.setPaused(true);
  };
  const closeBoard = useCallback(() => {
    setBoardOpen(false);
    sceneRef.current?.setPaused(false);
  }, []);
  const goStop = useCallback(
    (i: number) => {
      const idx = clamp(i, 0, stops.length - 1);
      setBoardStop(idx);
      setAimed(idx);
      sceneRef.current?.glideTo(stopD[idx] ?? 0);
    },
    [stops.length, stopD],
  );

  // ---- phone touch pad ----
  const compact = useMedia('(max-width: 760px)');
  const coarse = useMedia('(pointer: coarse)');
  const showPad = compact || coarse;
  const padPress = (move: number, turn: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    sceneRef.current?.setPad({ move, turn });
  };
  const padRelease = () => sceneRef.current?.setPad({ move: 0, turn: 0 });

  const meta = ERA_CRYPTO_META[era?.id ?? 'hadean'];
  const progress = (d / TRAIL_LEN) * 100;

  return (
    <div className="fp-app">
      <div ref={hostRef} className="fp-stage" />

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
        <div className="fp-top-right">{p.controls(compact)}</div>
      </header>

      <div className="fp-readout" aria-live="polite">
        <span className="fp-readout-era">{meta.marketName}</span>
        <span className="fp-readout-meta">
          {date} · SOL {Number.isFinite(price) ? fmtUsd(price) : '—'}
        </span>
      </div>

      <p className={`fp-hint${moved ? ' is-gone' : ''}`} aria-hidden={moved}>
        {showPad ? 'Hold ▲ to walk · Drag to look' : 'WASD / Arrows to walk · Drag to look · Space to auto-walk'}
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
              onKeyDown={spaceIsWalk}
              onKeyUp={spaceIsWalk}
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
          {showPad && (
            <div className="fp-pad" role="group" aria-label="Walk pad">
              {(
                [
                  ['up', 1, 0, '▲', 'Walk forward'],
                  ['left', 0, -1, '◀', 'Turn left'],
                  ['right', 0, 1, '▶', 'Turn right'],
                  ['down', -1, 0, '▼', 'Walk back'],
                ] as const
              ).map(([id, move, turn, glyph, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`fp-pad-btn fp-pad-${id}`}
                  aria-label={label}
                  onPointerDown={padPress(move, turn)}
                  onPointerUp={padRelease}
                  onPointerCancel={padRelease}
                  onLostPointerCapture={padRelease}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  {glyph}
                </button>
              ))}
            </div>
          )}
          <div className="fp-actions">
            <button
              type="button"
              className={`fp-auto${auto ? ' is-on' : ''}`}
              aria-pressed={auto}
              onClick={(e) => {
                pointerBlur(e);
                sceneRef.current?.toggleAuto();
              }}
              onKeyDown={spaceIsWalk}
              onKeyUp={spaceIsWalk}
            >
              {auto ? 'Pause walk' : 'Auto-walk'}
              {!showPad && <kbd>Space</kbd>}
            </button>
            <button
              type="button"
              className="fp-learn"
              onClick={(e) => {
                pointerBlur(e);
                openBoard();
              }}
              onKeyDown={spaceIsWalk}
              onKeyUp={spaceIsWalk}
            >
              Learn more
            </button>
          </div>
        </div>
      </footer>

      {p.renderBoard(boardStop, boardOpen, closeBoard, goStop)}
    </div>
  );
}

/** "2026 · SOLANA 1.0 & 2,701 RWAs" once the live catalogue count is known. */
function todayLabel(latestTs: number, rwaCount: number): string {
  const year = new Date(latestTs).getUTCFullYear();
  return rwaCount > 0 ? `${year} · SOLANA 1.0 & ${rwaCount.toLocaleString('en-US')} RWAs` : `${year} · SOLANA 1.0 TODAY`;
}
