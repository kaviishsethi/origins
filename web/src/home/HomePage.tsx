// `/`: Origins Home — instant-loading 3-chapter 4K Kurzgesagt 2.5D parallax showcase
// with direct entry doors into 2026 Wrapped (`/wrapped`) and Solana Stories (`/stories`).

import { useEffect, useMemo, useRef } from 'react';
import type { WorldData } from '../../../shared/types.ts';
import { ParallaxStage, type ParallaxSceneSpec, type ParallaxTransitionSpec } from '../parallax/ParallaxStage.tsx';
import { ArrowIcon } from '../ui/icons.tsx';
import { fmtUsd } from '../world/terrain.ts';
import { wrappedYearDaily } from '../wrapped/wrappedDeck.ts';
import './home.css';

const HOME_SCENES: readonly ParallaxSceneSpec[] = [
  {
    id: 'home-cover',
    sceneSrc: '/parallax/w1-scene-3840.webp',
    midSrc: '/parallax/w1-mid-3840.webp',
    nearSrc: '/parallax/w1-near-3840.webp',
    sceneMotion: { baseScale: 1.06, scaleDelta: 0.08, driftY: -2, pointerX: -0.55, pointerY: -0.35 },
    midMotion: { baseScale: 1.08, scaleDelta: 0.14, baseY: -3.5, driftY: 4.5, pointerX: 0.9, pointerY: 0.55 },
    nearMotion: { baseScale: 1.08, scaleDelta: 0.24, driftY: 6.5, pointerX: 1.7, pointerY: 1.0, blurMax: 3.5 },
    coverTitle: { text: 'ORIGINS', topPct: '18.5%', topPctMobile: '20%' },
  },
  {
    id: 'home-wrapped',
    sceneSrc: '/parallax/w2-scene-3840.webp',
    midSrc: '/parallax/w2-mid-3840.webp',
    nearSrc: '/parallax/w2-near-3840.webp',
    sceneMotion: { baseScale: 1.07, scaleDelta: 0.06, driftX: -2.2, pointerX: -0.5, pointerY: -0.35 },
    midMotion: { baseScale: 1.06, scaleDelta: 0.12, baseX: 1.5, driftX: -5, driftY: 2.5, pointerX: 0.95, pointerY: 0.6 },
    nearMotion: { baseScale: 1.08, scaleDelta: 0.18, baseX: 2.0, baseY: -1.5, driftX: -8.5, driftY: -2.5, pointerX: 1.65, pointerY: 0.95 },
  },
  {
    id: 'home-stories',
    sceneSrc: '/parallax/s1-scene-3840.webp',
    midSrc: '/parallax/s1-mid-3840.webp',
    nearSrc: '/parallax/s1-near-3840.webp',
    sceneMotion: { baseScale: 1.06, scaleDelta: 0.07, driftY: -1.8, pointerX: -0.5, pointerY: -0.3 },
    midMotion: { baseScale: 1.06, scaleDelta: 0.13, baseX: 1.5, driftX: 4.2, driftY: 2.6, pointerX: 0.9, pointerY: 0.5 },
    nearMotion: { baseScale: 1.08, scaleDelta: 0.2, driftY: 5.5, pointerX: 1.6, pointerY: 0.9 },
  },
];

const HOME_TRANSITIONS: readonly ParallaxTransitionSpec[] = [
  { start: 0.28, end: 0.36, direction: 'lateral', wipeSrc: '/parallax/wt-column-3840.webp' },
  { start: 0.64, end: 0.72, direction: 'vertical', wipeSrc: '/parallax/st-beam-3840.webp' },
];

function beatOpacity(p: number, enterStart: number, enterEnd: number, exitStart: number, exitEnd: number): number {
  if (p <= enterStart || p >= exitEnd) return 0;
  if (p < enterEnd) return (p - enterStart) / (enterEnd - enterStart);
  if (p > exitStart) return (exitEnd - p) / (exitEnd - exitStart);
  return 1;
}

export interface HomePageProps {
  world: WorldData | null;
  topRequest?: number;
  onWrapped: () => void;
  onWallet: () => void;
  onStories: (openArchive?: boolean) => void;
}

export function HomePage({ world, topRequest = 0, onWrapped, onWallet, onStories }: HomePageProps) {
  const scrollToRef = useRef<((targetP: number, instant?: boolean) => void) | null>(null);
  const handledTop = useRef(0);

  useEffect(() => {
    if (topRequest <= handledTop.current) return;
    handledTop.current = topRequest;
    scrollToRef.current?.(0);
  }, [topRequest]);

  const year = world ? (world.latestDate || world.generatedAt).slice(0, 4) : '2026';

  const yearLead = useMemo(() => {
    if (!world) {
      return 'Nine dated CoinGecko moments from Solana’s last twelve months. Tear open the network pack or scan any Solana wallet read-only.';
    }
    const pts = wrappedYearDaily(world);
    if (!pts.length) {
      return 'Nine dated CoinGecko moments from Solana’s last twelve months. Tear open the network pack or scan any Solana wallet read-only.';
    }
    let lo = pts[0].price;
    let hi = pts[0].price;
    for (const pt of pts) {
      if (pt.price < lo) lo = pt.price;
      if (pt.price > hi) hi = pt.price;
    }
    const lowText = fmtUsd(lo, lo < 10 ? 2 : 0);
    const highText = fmtUsd(hi, hi < 10 ? 2 : 0);
    return `Over the past twelve months, SOL traveled from ${lowText} to ${highText} across nine dated CoinGecko moments. Tear open the network pack or scan any wallet read-only.`;
  }, [world]);

  return (
    <ParallaxStage
      scenes={HOME_SCENES}
      transitions={HOME_TRANSITIONS}
      trackDvh={420}
      className="hm-px-root"
      scrollToRef={scrollToRef}
    >
      {({ p, scrollToP }) => {
        const coverOp = beatOpacity(p, -0.1, 0, 0.14, 0.25);
        const wrappedOp = beatOpacity(p, 0.36, 0.42, 0.58, 0.64);
        const storiesOp = beatOpacity(p, 0.72, 0.78, 2, 2);

        const coverActive = coverOp > 0.2;
        const wrappedActive = wrappedOp > 0.2;
        const storiesActive = storiesOp > 0.2;

        return (
          <>
            <section
              className={`px-beat${coverActive ? ' is-interactive' : ''}`}
              style={{ opacity: coverOp, visibility: coverOp <= 0.01 ? 'hidden' : 'visible' }}
              inert={!coverActive ? true : undefined}
              aria-hidden={coverOp <= 0.01 || undefined}
              aria-label="Origins home"
            >
              <button type="button" className="hm-scroll-cue" onClick={() => scrollToP(0.46)}>
                <span>Scroll to explore</span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M8 3v10M3.75 8.75 8 13l4.25-4.25" />
                </svg>
              </button>
            </section>

            <section
              className={`px-beat${wrappedActive ? ' is-interactive' : ''}`}
              style={{ opacity: wrappedOp, visibility: wrappedOp <= 0.01 ? 'hidden' : 'visible' }}
              inert={!wrappedActive ? true : undefined}
              aria-hidden={wrappedOp <= 0.01 || undefined}
              aria-labelledby="hm-wrapped-title"
            >
              <div className="hm-chapter px-copy-veil">
                <h2 id="hm-wrapped-title" className="px-headline">
                  {year} Wrapped
                </h2>
                <p className="px-lead">{yearLead}</p>
                <div className="px-actions">
                  <button type="button" className="px-btn px-btn-gold" onClick={onWrapped}>
                    Open {year} Pack <ArrowIcon />
                  </button>
                  <button type="button" className="px-btn px-btn-ghost" onClick={onWallet}>
                    Scan a Wallet
                  </button>
                </div>
              </div>
            </section>

            <section
              className={`px-beat${storiesActive ? ' is-interactive' : ''}`}
              style={{ opacity: storiesOp, visibility: storiesOp <= 0.01 ? 'hidden' : 'visible' }}
              inert={!storiesActive ? true : undefined}
              aria-hidden={storiesOp <= 0.01 || undefined}
              aria-labelledby="hm-stories-title"
            >
              <div className="hm-chapter px-copy-veil">
                <h2 id="hm-stories-title" className="px-headline">
                  Solana Stories
                </h2>
                <p className="px-lead">
                  Seven animated short films tracing Solana from Anatoly&apos;s 2017 spark to today&apos;s open road, rendered live from CoinGecko and DeFiLlama feeds.
                </p>
                <div className="px-actions">
                  <button type="button" className="px-btn px-btn-gold" onClick={() => onStories(false)}>
                    Watch Episode 01 <ArrowIcon />
                  </button>
                  <button type="button" className="px-btn px-btn-ghost" onClick={() => onStories(true)}>
                    All Seven Episodes
                  </button>
                </div>
              </div>
            </section>
          </>
        );
      }}
    </ParallaxStage>
  );
}
