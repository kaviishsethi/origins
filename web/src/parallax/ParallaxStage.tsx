// Shared 4K multi-plane 2.5D scroll parallax engine for Origins (Wrapped & Solana Stories).
//
// Features:
// - Fixed full-viewport stage over a scroll-height track (avoids Chromium HiDPI sticky clip bugs).
// - All 16:9 image planes (z-scene, z-mid, z-near, z-wipe) and the Z-sandwiched monumental cover
//   title share one cover-sized 16:9 overscan container so layers stay pixel-locked across viewports.
// - Live camera dolly-in reactivity via `energyRef` (0..1): dragging the Wrapped booster pack tear
//   smoothly pushes the 4K Cosmic Vault's 3 depth planes outward in real time at 60fps.
// - Strict wipe boundaries: incoming scenes remain `visibility: hidden` until the wipe's opaque
//   spine (`wt-column` or `st-beam`) engages `clip-path`, guaranteeing zero boundary flashes and
//   <= 6 active 4K textures at every scroll progress `p`.
// - Deterministic QA hooks (`?p=<0..1>`, `?screenshot=1`, `?reducedMotion=1`, `#screenshot-ready`).

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import './parallax.css';

export type WipeDirection = 'lateral' | 'vertical';

export interface ParallaxLayerMotion {
  baseScale?: number;
  scaleDelta?: number;
  baseX?: number;
  baseY?: number;
  driftX?: number;
  driftY?: number;
  pointerX?: number;
  pointerY?: number;
  /** Extra camera dolly scale driven by live pack-tear / supernova `energyRef` (0..1). */
  energyScale?: number;
  energyY?: number;
  blurMax?: number;
}

export interface ParallaxSceneSpec {
  id: string;
  sceneSrc: string;
  midSrc: string;
  nearSrc: string;
  sceneMotion?: ParallaxLayerMotion;
  midMotion?: ParallaxLayerMotion;
  nearMotion?: ParallaxLayerMotion;
  coverTitle?: {
    text: string;
    twoLine?: boolean;
    topPct?: string;
    topPctMobile?: string;
  };
}

export interface ParallaxTransitionSpec {
  start: number;
  end: number;
  direction: WipeDirection;
  wipeSrc: string;
}

export interface ParallaxQaConfig {
  screenshot: boolean;
  forcedP: number | null;
  reducedMotion: boolean;
}

export function readParallaxQa(): ParallaxQaConfig {
  if (typeof window === 'undefined') {
    return { screenshot: false, forcedP: null, reducedMotion: false };
  }
  const q = new URLSearchParams(window.location.search);
  const screenshot = q.get('screenshot') === '1';
  const rawP = q.get('p');
  const parsedP = rawP !== null && rawP.trim() !== '' ? Number(rawP) : NaN;
  const forcedP = Number.isFinite(parsedP) ? Math.max(0, Math.min(1, parsedP)) : null;
  const mediaReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const reducedMotion = q.get('reducedMotion') === '1' || mediaReduced;
  return { screenshot, forcedP, reducedMotion };
}

export interface ParallaxStageProps {
  scenes: readonly ParallaxSceneSpec[];
  transitions: readonly ParallaxTransitionSpec[];
  trackDvh?: number;
  initialP?: number;
  locked?: boolean;
  lockedP?: number;
  /** Optional 0..1 live reactivity ref (e.g. foil pack tear & supernova rip) for 60fps 3-plane dolly-in. */
  energyRef?: RefObject<number>;
  className?: string;
  onProgress?: (p: number) => void;
  scrollToRef?: { current: ((targetP: number, instant?: boolean) => void) | null };
  children: (state: {
    p: number;
    reducedMotion: boolean;
    screenshot: boolean;
    scrollToP: (targetP: number, instant?: boolean) => void;
  }) => ReactNode;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function layerTransform(
  m: ParallaxLayerMotion | undefined,
  u: number,
  px: number,
  py: number,
  energy: number,
  reducedMotion: boolean,
): string {
  const baseScale = m?.baseScale ?? 1.04;
  const scaleDelta = reducedMotion ? 0 : (m?.scaleDelta ?? 0);
  const energyScale = reducedMotion ? 0 : (m?.energyScale ?? 0) * energy;
  const scale = baseScale + scaleDelta * u + energyScale;
  const bx = m?.baseX ?? 0;
  const by = m?.baseY ?? 0;
  const dx = reducedMotion ? 0 : (m?.driftX ?? 0) * u;
  const dy = reducedMotion ? 0 : (m?.driftY ?? 0) * u + (m?.energyY ?? 0) * energy;
  const ptx = reducedMotion ? 0 : (m?.pointerX ?? 0) * px;
  const pty = reducedMotion ? 0 : (m?.pointerY ?? 0) * py;
  return `translate3d(${(bx + dx + ptx).toFixed(3)}%, ${(by + dy + pty).toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
}

export function ParallaxStage({
  scenes,
  transitions,
  trackDvh = 440,
  initialP = 0,
  locked = false,
  lockedP = 0.9,
  energyRef,
  className,
  onProgress,
  scrollToRef,
  children,
}: ParallaxStageProps) {
  const qa = useMemo(() => readParallaxQa(), []);
  const startP = locked ? lockedP : (qa.forcedP ?? initialP);

  const [p, setP] = useState<number>(startP);
  const [bootReady, setBootReady] = useState<boolean>(qa.screenshot);

  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRefs = useRef<Array<HTMLDivElement | null>>([]);
  const layerRefs = useRef<Array<{ scene: HTMLImageElement | null; mid: HTMLImageElement | null; near: HTMLImageElement | null }>>([]);
  const coverTitleRef = useRef<HTMLDivElement | null>(null);
  const wipeRefs = useRef<Array<HTMLImageElement | null>>([]);

  while (layerRefs.current.length < scenes.length) {
    layerRefs.current.push({ scene: null, mid: null, near: null });
  }

  const currentP = useRef<number>(startP);
  const targetP = useRef<number>(startP);
  const pointerCurr = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerTarget = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const energyCurr = useRef<number>(0);
  const lastReactP = useRef<number>(startP);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const applyFrame = useCallback(
    (progress: number, px: number, py: number, energy: number) => {
      const reduced = qa.reducedMotion;
      const n = scenes.length;
      const inW = transitions.map((tr) => progress >= tr.start && progress <= tr.end);
      const wVals = transitions.map((tr, idx) =>
        inW[idx] ? smoothstep(tr.start, tr.end, progress) : progress > tr.end ? 1 : 0,
      );

      const clips: string[] = new Array(n).fill('none');
      for (let t = 0; t < transitions.length; t++) {
        const tr = transitions[t];
        const wipeEl = wipeRefs.current[t];
        if (inW[t]) {
          const w = wVals[t];
          if (tr.direction === 'lateral') {
            const tx = 64 - 128 * w;
            const seamX = Math.max(0, Math.min(100, 50 + tx));
            if (t + 1 < n) clips[t + 1] = `inset(0 0 0 ${seamX.toFixed(3)}%)`;
            if (wipeEl) {
              wipeEl.style.visibility = 'visible';
              wipeEl.style.transform = `translate3d(${tx.toFixed(3)}%, 0, 0) scale(1.03)`;
            }
          } else {
            const ty = 64 - 128 * w;
            const seamY = Math.max(0, Math.min(100, 50 + ty));
            if (t + 1 < n) clips[t + 1] = `inset(${seamY.toFixed(3)}% 0 0 0)`;
            if (wipeEl) {
              wipeEl.style.visibility = 'visible';
              wipeEl.style.transform = `translate3d(0, ${ty.toFixed(3)}%, 0) scale(1.03)`;
            }
          }
        } else if (wipeEl) {
          wipeEl.style.visibility = 'hidden';
          wipeEl.style.transform = 'none';
        }
      }

      let u0 = 0;
      let vis0 = true;

      for (let i = 0; i < n; i++) {
        const container = sceneRefs.current[i];
        const refs = layerRefs.current[i];
        const spec = scenes[i];
        if (!container || !refs) continue;

        const prevT = i > 0 ? transitions[i - 1] : undefined;
        const nextT = i < transitions.length ? transitions[i] : undefined;
        const vis = (prevT ? progress >= prevT.start : true) && (nextT ? progress <= nextT.end : true);
        if (i === 0) vis0 = vis;

        if (!vis) {
          container.style.visibility = 'hidden';
          container.style.clipPath = 'none';
          if (refs.scene) { refs.scene.style.willChange = 'auto'; refs.scene.style.filter = 'none'; }
          if (refs.mid) { refs.mid.style.willChange = 'auto'; refs.mid.style.filter = 'none'; }
          if (refs.near) { refs.near.style.willChange = 'auto'; refs.near.style.filter = 'none'; }
          continue;
        }

        container.style.visibility = 'visible';
        container.style.zIndex = String(i + 1);
        container.style.clipPath = clips[i];

        const segStart = prevT ? prevT.start : 0;
        const segEnd = nextT ? nextT.end : 1;
        const u = segEnd > segStart ? clamp01((progress - segStart) / (segEnd - segStart)) : 0;
        if (i === 0) u0 = u;

        const sceneEnergy = i === n - 1 ? energy : 0;
        if (refs.scene) {
          refs.scene.style.willChange = 'transform';
          refs.scene.style.transform = layerTransform(spec.sceneMotion, u, px, py, sceneEnergy, reduced);
        }
        if (refs.mid) {
          refs.mid.style.willChange = 'transform';
          refs.mid.style.transform = layerTransform(spec.midMotion, u, px, py, sceneEnergy, reduced);
        }
        if (refs.near) {
          const cullNear =
            (nextT !== undefined && inW[i] && wVals[i] > 0.5) ||
            (prevT !== undefined && inW[i - 1] && wVals[i - 1] < 0.5);

          if (cullNear) {
            refs.near.style.visibility = 'hidden';
            refs.near.style.willChange = 'auto';
            refs.near.style.filter = 'none';
          } else {
            refs.near.style.visibility = 'visible';
            refs.near.style.willChange = 'transform';
            refs.near.style.transform = layerTransform(spec.nearMotion, u, px, py, sceneEnergy, reduced);
            const maxBlur = !reduced && spec.nearMotion?.blurMax ? spec.nearMotion.blurMax : 0;
            if (maxBlur > 0) {
              const blurPx = u > 0.35 ? ((u - 0.35) / 0.65) * maxBlur : 0;
              refs.near.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
            } else {
              refs.near.style.filter = 'none';
            }
          }
        }
      }

      if (coverTitleRef.current) {
        const titleFade = 1 - smoothstep(0.08, 0.24, progress);
        if (titleFade <= 0.005 || !vis0) {
          coverTitleRef.current.style.visibility = 'hidden';
          coverTitleRef.current.style.opacity = '0';
        } else {
          coverTitleRef.current.style.visibility = 'visible';
          coverTitleRef.current.style.opacity = titleFade.toFixed(3);
          const driftY = reduced ? 0 : -u0 * 14;
          const driftScale = reduced ? 1 : 1 + u0 * 0.05;
          const ptx = reduced ? 0 : px * 0.45;
          const pty = reduced ? 0 : py * 0.3;
          coverTitleRef.current.style.transform = `translate3d(${ptx.toFixed(3)}%, ${(driftY + pty).toFixed(3)}%, 0) scale(${driftScale.toFixed(4)})`;
        }
      }
    },
    [qa.reducedMotion, scenes, transitions],
  );

  const scrollToP = useCallback(
    (nextP: number, instant = false) => {
      const clamped = clamp01(nextP);
      if (qa.screenshot || locked) {
        currentP.current = clamped;
        targetP.current = clamped;
        applyFrame(clamped, 0, 0, energyCurr.current);
        setP(clamped);
        onProgressRef.current?.(clamped);
        return;
      }
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: Math.round(clamped * maxScroll),
        behavior: instant || qa.reducedMotion ? 'auto' : 'smooth',
      });
    },
    [applyFrame, locked, qa.reducedMotion, qa.screenshot],
  );

  useEffect(() => {
    if (scrollToRef) scrollToRef.current = scrollToP;
  }, [scrollToP, scrollToRef]);

  useLayoutEffect(() => {
    if (qa.screenshot || locked) {
      const val = locked ? lockedP : (qa.forcedP ?? initialP);
      currentP.current = val;
      targetP.current = val;
      applyFrame(val, 0, 0, 0);
      setP(val);
      onProgressRef.current?.(val);
      return;
    }
    if (qa.forcedP !== null || initialP > 0) {
      const val = qa.forcedP ?? initialP;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, Math.round(val * maxScroll));
      currentP.current = val;
      targetP.current = val;
      applyFrame(val, 0, 0, 0);
      setP(val);
      onProgressRef.current?.(val);
    } else {
      applyFrame(0, 0, 0, 0);
      onProgressRef.current?.(0);
    }
  }, [applyFrame, initialP, locked, lockedP, qa.forcedP, qa.screenshot]);

  useEffect(() => {
    if (qa.screenshot) return;

    const readScrollP = () => {
      if (locked) return lockedP;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 1) return 0;
      return clamp01(window.scrollY / maxScroll);
    };

    const onScroll = () => {
      targetP.current = readScrollP();
    };

    const finePointer = !qa.reducedMotion && (window.matchMedia?.('(pointer: fine)').matches ?? false);
    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerTarget.current = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) };
    };
    const onPointerLeave = () => {
      pointerTarget.current = { x: 0, y: 0 };
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerleave', onPointerLeave);
    }

    let raf = 0;
    let lastDrawnP = -1;
    let lastDrawnPx = NaN;
    let lastDrawnPy = NaN;
    let lastDrawnEnergy = NaN;
    const tick = () => {
      const target = locked ? lockedP : targetP.current;
      const targetEnergy = energyRef?.current ?? 0;
      const targetPx = locked ? 0 : pointerTarget.current.x;
      const targetPy = locked ? 0 : pointerTarget.current.y;
      if (qa.reducedMotion) {
        currentP.current = target;
        pointerCurr.current = { x: 0, y: 0 };
        energyCurr.current = 0;
      } else {
        const dp = target - currentP.current;
        currentP.current = Math.abs(dp) < 0.00035 ? target : currentP.current + dp * 0.2;
        const dpx = targetPx - pointerCurr.current.x;
        const dpy = targetPy - pointerCurr.current.y;
        pointerCurr.current.x = Math.abs(dpx) < 0.0004 ? targetPx : pointerCurr.current.x + dpx * 0.08;
        pointerCurr.current.y = Math.abs(dpy) < 0.0004 ? targetPy : pointerCurr.current.y + dpy * 0.08;
        const de = targetEnergy - energyCurr.current;
        energyCurr.current = Math.abs(de) < 0.0004 ? targetEnergy : energyCurr.current + de * 0.16;
      }

      if (
        Math.abs(currentP.current - lastDrawnP) > 1e-5 ||
        Math.abs(pointerCurr.current.x - lastDrawnPx) > 1e-5 ||
        Math.abs(pointerCurr.current.y - lastDrawnPy) > 1e-5 ||
        Math.abs(energyCurr.current - lastDrawnEnergy) > 1e-5
      ) {
        lastDrawnP = currentP.current;
        lastDrawnPx = pointerCurr.current.x;
        lastDrawnPy = pointerCurr.current.y;
        lastDrawnEnergy = energyCurr.current;
        applyFrame(currentP.current, pointerCurr.current.x, pointerCurr.current.y, energyCurr.current);
      }

      if (Math.abs(currentP.current - lastReactP.current) > 0.0025) {
        lastReactP.current = currentP.current;
        setP(currentP.current);
        onProgressRef.current?.(currentP.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (finePointer) {
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerleave', onPointerLeave);
      }
    };
  }, [applyFrame, energyRef, locked, lockedP, qa.reducedMotion, qa.screenshot]);

  useEffect(() => {
    let cancelled = false;
    const stage = stageRef.current;
    if (!stage) return;

    const allImgs = Array.from(stage.querySelectorAll<HTMLImageElement>('img'));
    const waitImg = (img: HTMLImageElement) =>
      new Promise<void>((resolve) => {
        if (img.complete && img.naturalWidth > 0) {
          resolve();
          return;
        }
        const done = () => {
          img.removeEventListener('load', done);
          img.removeEventListener('error', done);
          resolve();
        };
        img.addEventListener('load', done);
        img.addEventListener('error', done);
      });

    const criticalImgs = qa.screenshot
      ? allImgs
      : allImgs.filter((img) => img.dataset.scene === '0');

    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 8000));
    const readyPromise = Promise.race([
      Promise.all([
        ...criticalImgs.map(waitImg),
        document.fonts?.ready ?? Promise.resolve(),
      ]),
      timeout,
    ]);

    void readyPromise.then(() => {
      if (cancelled) return;
      setBootReady(true);
      applyFrame(currentP.current, pointerCurr.current.x, pointerCurr.current.y, energyCurr.current);

      if (qa.screenshot) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!cancelled) document.body.id = 'screenshot-ready';
          });
        });
      } else {
        for (const img of allImgs) {
          if (img.dataset.scene !== '0' && typeof img.decode === 'function') {
            img.decode().catch(() => undefined);
          }
        }
      }
    });

    return () => {
      cancelled = true;
      if (qa.screenshot && document.body.id === 'screenshot-ready') {
        document.body.removeAttribute('id');
      }
    };
  }, [applyFrame, qa.screenshot]);

  return (
    <div
      className={`px-root${locked ? ' is-locked' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--px-track-height': `${trackDvh}dvh` } as CSSProperties}
    >
      <div className="px-track" aria-hidden />

      <div ref={stageRef} className="px-stage">
        <div className="px-canvas" aria-hidden>
          {scenes.map((scene, i) => (
            <div
              key={scene.id}
              ref={(el) => { sceneRefs.current[i] = el; }}
              className="px-scene"
              data-scene-id={scene.id}
            >
              <img
                ref={(el) => { layerRefs.current[i].scene = el; }}
                className="px-layer px-layer-scene"
                src={scene.sceneSrc}
                alt=""
                data-scene={String(i)}
                fetchPriority={i === 0 ? 'high' : 'auto'}
              />

              {i === 0 && scene.coverTitle && (
                <div
                  ref={coverTitleRef}
                  className="px-cover-title-wrap"
                  style={{
                    '--px-cover-top': scene.coverTitle.topPct ?? '22%',
                    '--px-cover-top-mobile': scene.coverTitle.topPctMobile ?? '24%',
                  } as CSSProperties}
                >
                  <h1 className={`px-cover-title${scene.coverTitle.twoLine ? ' is-two-line' : ''}`}>
                    {scene.coverTitle.text}
                  </h1>
                </div>
              )}

              <img
                ref={(el) => { layerRefs.current[i].mid = el; }}
                className="px-layer px-layer-mid"
                src={scene.midSrc}
                alt=""
                data-scene={String(i)}
                fetchPriority={i === 0 ? 'high' : 'auto'}
              />

              <img
                ref={(el) => { layerRefs.current[i].near = el; }}
                className="px-layer px-layer-near"
                src={scene.nearSrc}
                alt=""
                data-scene={String(i)}
                fetchPriority={i === 0 ? 'high' : 'auto'}
              />
            </div>
          ))}

          {transitions.map((tr, i) => (
            <img
              key={`wipe-${i}`}
              ref={(el) => { wipeRefs.current[i] = el; }}
              className="px-wipe"
              src={tr.wipeSrc}
              alt=""
              data-scene={`wipe-${i}`}
              style={{ visibility: 'hidden' }}
            />
          ))}
        </div>

        <div className="px-ui">
          {children({ p, reducedMotion: qa.reducedMotion, screenshot: qa.screenshot, scrollToP })}
        </div>
      </div>

      <div
        id="stage-loader"
        className={`px-loader${qa.screenshot ? ' is-instant-hide' : bootReady ? ' is-ready' : ''}`}
        aria-hidden
      >
        <span className="px-loader-word">Origins</span>
      </div>
    </div>
  );
}
