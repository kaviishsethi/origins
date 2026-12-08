// Plays any FilmDefinition on one 16:9 canvas. The film is a pure function of time, so the player only
// owns the clock (play, pause, seek), the soundtrack session and the recorder. Controls follow real
// players: one floating pill bar (play, act scrubber, elapsed and remaining time, sound, Inspect data,
// Export MP4, or WebM where the browser cannot record MP4) that fades while the film plays and the pointer rests; tapping the film toggles playback.
//
// Sound is the app's one sound preference (the top bar's toggle and this bar's are the same switch);
// the film's score plays through its own FilmAudio, and the app's ambient bed rests while it does.
//
// Keys: Space play/pause · ←/→ previous/next act · M sound · Esc closes the data panel. They stand down
// while a text field or a modal dialog (the Dispatch drawer) has focus.

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import * as sound from '../../anim/soundEngine.ts';
import { isTypingTarget } from '../../ui/keys.ts';
import { FilmAudio } from './audio.ts';
import { EXPORT_WIDTH, datedFilename, preferredFilmFormat, saveBlob, startRecording, type Recording } from './exporter.ts';
import { STAGE_H, STAGE_W, type FilmDefinition, type FrameState } from './types.ts';
import './film.css';

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The recorder holds the end frame this long so the file ends on it. */
const END_HOLD_MS = 500;

function actAt(film: FilmDefinition, t: number): number {
  let a = 0;
  film.acts.forEach((act, i) => {
    if (t >= act.start) a = i;
  });
  return a;
}

export function FilmPlayer({ film }: { film: FilmDefinition }) {
  const D = film.durationSec;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const remainRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const tRef = useRef(0);
  const playingRef = useRef(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const audioRef = useRef<FilmAudio | null>(null);
  const recRef = useRef<Recording | null>(null);
  const frameState = useRef<FrameState>({ exporting: false });

  const [playing, setPlaying] = useState(playingRef.current);
  const [muted, setMuted] = useState(sound.isMuted());
  const [progress, setProgress] = useState<number | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [inspect, setInspect] = useState(false);
  const [idle, setIdle] = useState(false);
  const [exportExt] = useState(() => preferredFilmFormat()?.ext ?? 'mp4');
  const [act, setAct] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const setPlay = useCallback(
    (next: boolean) => {
      if (next && tRef.current >= D) tRef.current = 0;
      playingRef.current = next;
      setPlaying(next);
    },
    [D],
  );

  const ensureAudio = useCallback((): FilmAudio | null => {
    if (!film.scheduleAudio) return null;
    if (!audioRef.current) {
      try {
        audioRef.current = new FilmAudio(mutedRef.current);
      } catch {
        return null;
      }
    }
    void audioRef.current.resume();
    return audioRef.current;
  }, [film]);

  useEffect(
    () => () => {
      recRef.current?.stop(true);
      audioRef.current?.close();
      audioRef.current = null;
    },
    [],
  );

  const seek = useCallback(
    (t: number) => {
      tRef.current = Math.min(D, Math.max(0, t));
      audioRef.current?.resync();
    },
    [D],
  );

  // Canvas size: fit 16:9 in the stage, backed at device pixels (fixed 1920×1080 while exporting).
  const resize = useCallback(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const cssW = Math.min(stage.clientWidth, (stage.clientHeight * STAGE_W) / STAGE_H);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${(cssW * STAGE_H) / STAGE_W}px`;
    const bw = frameState.current.exporting ? EXPORT_WIDTH : Math.min(2560, Math.round(cssW * Math.min(window.devicePixelRatio || 1, 2)));
    if (canvas.width !== bw) {
      canvas.width = bw;
      canvas.height = Math.round((bw * STAGE_H) / STAGE_W);
    }
  }, []);

  useEffect(() => {
    resize();
    const ro = new ResizeObserver(resize);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [resize]);

  // The frame loop.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const g = canvas.getContext('2d', { alpha: false })!;
    let last = performance.now();
    let raf = 0;
    let shownAct = -1;
    let shownPct = -1;
    let holding: Recording | null = null;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playingRef.current) {
        tRef.current = Math.min(D, tRef.current + dt);
        if (tRef.current >= D) {
          const r = recRef.current;
          if (r && holding !== r) {
            holding = r;
            window.setTimeout(() => r.stop(), END_HOLD_MS);
          } else if (!r) {
            playingRef.current = false;
            setPlaying(false);
          }
        }
      }
      const t = tRef.current;
      const k = canvas.width / STAGE_W;
      g.setTransform(k, 0, 0, k, 0, 0);
      film.renderFrame(g, t, frameState.current);
      audioRef.current?.update(film, t, playingRef.current);
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${t / D})`;
      if (elapsedRef.current) elapsedRef.current.textContent = fmtTime(t);
      if (remainRef.current) remainRef.current.textContent = `−${fmtTime(Math.ceil(D - t))}`;
      trackRef.current?.setAttribute('aria-valuenow', String(Math.round(t)));
      const a = actAt(film, t);
      if (a !== shownAct) {
        shownAct = a;
        setAct(a);
      }
      const pct = Math.round((t / D) * 100);
      if (recRef.current && !recRef.current.stopping && pct !== shownPct) {
        shownPct = pct;
        setProgress(t / D);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [film, D]);

  const jumpAct = useCallback(
    (dir: -1 | 1) => {
      const t = tRef.current;
      const cur = actAt(film, t);
      if (dir > 0) {
        if (cur < film.acts.length - 1) seek(film.acts[cur + 1].start);
        return;
      }
      // Back restarts the current act unless the playhead is already at its top.
      seek(film.acts[t - film.acts[cur].start > 1 ? cur : Math.max(0, cur - 1)].start);
    },
    [film, seek],
  );

  // Follow the shared switch. An unmute always comes from a click or key press, so the film's audio
  // context may start here.
  useEffect(
    () =>
      sound.onMuteChange((next) => {
        mutedRef.current = next;
        setMuted(next);
        (next ? audioRef.current : ensureAudio())?.setMuted(next);
      }),
    [ensureAudio],
  );

  const toggleMute = useCallback(() => sound.toggleMute(), []);

  const startExport = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || recRef.current) return;
    setExportError(null);
    const audio = ensureAudio();
    await audio?.resume();
    frameState.current.exporting = true;
    resize();
    let rec: Recording;
    try {
      rec = startRecording(canvas, audio?.stream ?? null);
    } catch (e) {
      frameState.current.exporting = false;
      resize();
      setExportError(e instanceof Error ? e.message : 'This browser cannot record video.');
      return;
    }
    recRef.current = rec;
    setInspect(false);
    seek(0);
    setProgress(0);
    setPlay(true);
    const blob = await rec.done;
    if (recRef.current !== rec) return;
    recRef.current = null;
    frameState.current.exporting = false;
    resize();
    setProgress(null);
    playingRef.current = false;
    setPlaying(false);
    if (blob) saveBlob(blob, datedFilename(film.exportFilename, rec.ext));
  }, [ensureAudio, film.exportFilename, resize, seek, setPlay]);

  const cancelExport = useCallback(() => recRef.current?.stop(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if ((e.target as Element | null)?.closest?.('dialog')) return;
      if (e.key === 'Escape') {
        setInspect(false);
        return;
      }
      if (recRef.current) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlay(!playingRef.current);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        jumpAct(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        jumpAct(-1);
      } else if (e.key === 'm' || e.key === 'M') toggleMute();
      else return;
      setIdle(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jumpAct, setPlay, toggleMute]);

  // Controls fade out while the film plays and the pointer rests.
  useEffect(() => {
    if (!playing || inspect) {
      setIdle(false);
      return;
    }
    let timer = window.setTimeout(() => setIdle(true), 2600);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2600);
    };
    window.addEventListener('pointermove', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
    };
  }, [playing, inspect]);

  const scrub = (e: RPointerEvent<HTMLDivElement>) => {
    if (recRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * D);
  };

  const locked = progress !== null;
  return (
    <div className={`gf-player${idle ? ' is-idle' : ''}`}>
      <div className="gf-stage" ref={stageRef} onClick={() => !locked && setPlay(!playingRef.current)}>
        <canvas ref={canvasRef} className="gf-canvas" role="img" aria-label={film.title} />
      </div>

      {progress !== null && (
        <div className="gf-pill" role="status">
          <span className="gf-rec-dot" aria-hidden />
          Recording {Math.round(progress * 100)}% · keep this tab visible
          <button className="gf-pill-cancel" onClick={cancelExport}>
            Cancel
          </button>
        </div>
      )}
      {exportError && !locked && (
        <div className="gf-pill gf-pill-error" role="alert">
          {exportError}
        </div>
      )}

      <div className="gf-bar" onClick={(e) => e.stopPropagation()}>
        <button className="gf-icon" onClick={() => setPlay(!playing)} disabled={locked} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 20 20" aria-hidden>
              <rect x="4.5" y="3.5" width="4" height="13" rx="1.5" />
              <rect x="11.5" y="3.5" width="4" height="13" rx="1.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden>
              <path d="M6 3.8 Q6 2.6 7.1 3.2 L16.2 9.1 Q17.1 9.7 16.2 10.3 L7.1 16.6 Q6 17.3 6 16.1Z" />
            </svg>
          )}
        </button>
        <span className="gf-time" ref={elapsedRef}>
          0:00
        </span>
        <div
          className="gf-track"
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Timeline"
          aria-valuemin={0}
          aria-valuemax={D}
          aria-valuetext={`Act ${act + 1}: ${film.acts[act]?.title ?? ''}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            scrub(e);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && scrub(e)}
        >
          <div className="gf-rail">
            <div className="gf-fill" ref={fillRef} />
          </div>
          {film.acts.map((a, i) => (
            <button
              key={a.title}
              className={`gf-tick${i === act ? ' is-on' : ''}`}
              style={{ left: `${(a.start / D) * 100}%` }}
              disabled={locked}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => seek(a.start)}
              title={`Act ${i + 1} · ${a.title}`}
              aria-label={`Act ${i + 1}: ${a.title}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <span className="gf-time" ref={remainRef}>
          −{fmtTime(D)}
        </span>
        {film.scheduleAudio && (
          <button className="gf-icon" onClick={toggleMute} aria-label={muted ? 'Sound on' : 'Mute'} aria-pressed={!muted}>
            {muted ? (
              <svg viewBox="0 0 20 20" aria-hidden>
                <path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" />
                <path d="M13 7.5l4 5M17 7.5l-4 5" className="gf-stroke" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" aria-hidden>
                <path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" />
                <path d="M13.2 7a4 4 0 0 1 0 6M15.6 4.8a7 7 0 0 1 0 10.4" className="gf-stroke" />
              </svg>
            )}
          </button>
        )}
        <button className="gf-btn gf-btn-quiet" onClick={() => setInspect(true)} disabled={locked}>
          Inspect data
        </button>
        <button className="gf-btn" onClick={() => void startExport()} disabled={locked}>
          Export {exportExt === 'webm' ? 'WebM' : 'MP4'}
        </button>
      </div>

      {inspect && (
        <InspectPanel attribution={film.attribution} onClose={() => setInspect(false)}>
          {film.inspectContent}
        </InspectPanel>
      )}
    </div>
  );
}

function InspectPanel({ attribution, onClose, children }: { attribution: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <>
      <div className="gf-scrim" onClick={onClose} aria-hidden />
      <aside className="gf-inspect" role="dialog" aria-modal="true" aria-labelledby="gf-inspect-title">
        <header>
          <h2 id="gf-inspect-title">Data behind this film</h2>
          <button ref={closeRef} className="gf-icon" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 20 20" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" className="gf-stroke" />
            </svg>
          </button>
        </header>
        <p className="gf-credit">{attribution}</p>
        {children}
      </aside>
    </>
  );
}
