// `/stories`: Solana Stories — lands directly in the 4K Screening Observatory (`s2`)
// with the live 60fps HTML5 canvas `<Film />` player, and scrolls cleanly through a vertical
// light-beam wipe into the 7-episode Season Program (`s3`).

import { Suspense, lazy, useEffect, useRef, type ComponentType, type LazyExoticComponent } from 'react';
import { ParallaxStage, type ParallaxSceneSpec, type ParallaxTransitionSpec } from '../parallax/ParallaxStage.tsx';
import { EPISODES, type Episode } from './episodes.ts';
import './studio.css';

const FILMS: Record<string, LazyExoticComponent<ComponentType>> = {
  'the-fastest-road': lazy(() => import('./episodes/fastestRoad/FastestRoadEpisode.tsx').then((m) => ({ default: m.FastestRoadEpisode }))),
  'the-builders-stayed': lazy(() => import('./episodes/buildersStayed/BuildersStayedEpisode.tsx').then((m) => ({ default: m.BuildersStayedEpisode }))),
  'rush-hour': lazy(() => import('./episodes/rushHour/RushHourEpisode.tsx').then((m) => ({ default: m.RushHourEpisode }))),
  'the-top': lazy(() => import('./episodes/theTop/TheTopEpisode.tsx').then((m) => ({ default: m.TheTopEpisode }))),
  'wall-street-moves-in': lazy(() => import('./episodes/wallStreet/WallStreetEpisode.tsx').then((m) => ({ default: m.WallStreetEpisode }))),
  'busiest-ever': lazy(() => import('./episodes/busiestEver/BusiestEverEpisode.tsx').then((m) => ({ default: m.BusiestEverEpisode }))),
  'still-open': lazy(() => import('./episodes/stillOpen/StillOpenEpisode.tsx').then((m) => ({ default: m.StillOpenEpisode }))),
};

const STORIES_SCENES: readonly ParallaxSceneSpec[] = [
  {
    id: 'stories-theater',
    sceneSrc: '/parallax/s2-scene-3840.webp',
    midSrc: '/parallax/s2-mid-3840.webp',
    nearSrc: '/parallax/s2-near-3840.webp',
    sceneMotion: { baseScale: 1.05, scaleDelta: 0.05, driftY: -1.2, pointerX: -0.4, pointerY: -0.25 },
    midMotion: { baseScale: 1.06, scaleDelta: 0.1, baseY: 1.4, driftY: 2.8, pointerX: 0.75, pointerY: 0.45 },
    nearMotion: { baseScale: 1.07, scaleDelta: 0.15, driftY: 3.5, pointerX: 1.4, pointerY: 0.75 },
  },
  {
    id: 'stories-archive',
    sceneSrc: '/parallax/s3-scene-3840.webp',
    midSrc: '/parallax/s3-mid-3840.webp',
    nearSrc: '/parallax/s3-near-3840.webp',
    sceneMotion: { baseScale: 1.06, scaleDelta: 0.06, driftX: -2.0, pointerX: -0.5, pointerY: -0.3 },
    midMotion: { baseScale: 1.06, scaleDelta: 0.12, baseX: 1.2, driftX: -4.8, driftY: 2.2, pointerX: 0.9, pointerY: 0.55 },
    nearMotion: { baseScale: 1.08, scaleDelta: 0.2, baseX: -1.5, driftX: -8.0, driftY: 4.0, pointerX: 1.7, pointerY: 0.95 },
  },
];

const STORIES_TRANSITIONS: readonly ParallaxTransitionSpec[] = [
  { start: 0.36, end: 0.54, direction: 'vertical', wipeSrc: '/parallax/st-beam-3840.webp' },
];

function beatOpacity(p: number, enterStart: number, enterEnd: number, exitStart: number, exitEnd: number): number {
  if (p <= enterStart || p >= exitEnd) return 0;
  if (p < enterEnd) return (p - enterStart) / (enterEnd - enterStart);
  if (p > exitStart) return (exitEnd - p) / (exitEnd - exitStart);
  return 1;
}

export interface ShortsStudioProps {
  episode: Episode;
  /** Open directly at the Season Program (`#episodes`). */
  initialArchive?: boolean;
  onSelect: (slug: string) => void;
  onWrapped: () => void;
}

export function ShortsStudio({
  episode,
  initialArchive = false,
  onSelect,
  onWrapped,
}: ShortsStudioProps) {
  const scrollToRef = useRef<((targetP: number, instant?: boolean) => void) | null>(null);
  const Film = episode.status === 'live' ? FILMS[episode.slug] : undefined;
  const live = Film !== undefined;

  useEffect(() => {
    if (initialArchive) scrollToRef.current?.(1, true);
  }, [initialArchive]);

  return (
    <ParallaxStage
      scenes={STORIES_SCENES}
      transitions={STORIES_TRANSITIONS}
      trackDvh={240}
      initialP={initialArchive ? 1 : 0}
      className="st-px-root"
      scrollToRef={scrollToRef}
    >
      {({ p, scrollToP }) => {
        const theaterOp = beatOpacity(p, -0.1, 0, 0.24, 0.36);
        const archiveOp = beatOpacity(p, 0.54, 0.66, 2, 2);

        const theaterActive = theaterOp > 0.2;
        const archiveActive = archiveOp > 0.2;

        return (
          <>
            <main
              className={`px-beat st-px-theater${theaterActive ? ' is-interactive' : ''}`}
              style={{ opacity: theaterOp, visibility: theaterOp <= 0.01 ? 'hidden' : 'visible' }}
              inert={!theaterActive ? true : undefined}
              aria-hidden={theaterOp <= 0.01 || undefined}
            >
              <div className="st-theater-frame">
                <div className="st-stage" data-live={live || undefined}>
                  {live ? (
                    <Suspense key={episode.slug} fallback={<div className="st-loading" aria-hidden />}>
                      <Film />
                    </Suspense>
                  ) : (
                    <ComingNext episode={episode} onFirst={() => onSelect(EPISODES[0].slug)} />
                  )}
                </div>

                <section className="st-info" aria-labelledby="st-title">
                  <div className="st-copy">
                    <h2 id="st-title">{episode.title}</h2>
                    <p className="st-teaser">
                      <span className="st-sector-inline">{episode.era}</span>
                      <span className="st-sep" aria-hidden>:</span>
                      {episode.teaser}
                    </p>
                  </div>
                  <div className="st-info-actions">
                    <button type="button" className="px-btn px-btn-ghost" onClick={() => scrollToP(1)}>
                      All 7 Episodes
                    </button>
                  </div>
                </section>
              </div>
            </main>

            <section
              className={`px-beat st-px-archive${archiveActive ? ' is-interactive' : ''}`}
              style={{ opacity: archiveOp, visibility: archiveOp <= 0.01 ? 'hidden' : 'visible' }}
              inert={!archiveActive ? true : undefined}
              aria-hidden={archiveOp <= 0.01 || undefined}
              aria-labelledby="st-archive-heading"
            >
              <div className="st-archive-inner">
                <div className="st-archive-head px-copy-veil">
                  <h2 id="st-archive-heading" className="px-headline">
                    Seven stretches of the road
                  </h2>
                  <p className="px-lead">
                    Every film renders from live CoinGecko and DeFiLlama feeds, tracing Solana from Anatoly&apos;s 2017 spark to today&apos;s open road.
                  </p>
                </div>

                <div className="st-program">
                  <nav className="st-list-nav" aria-label="Solana Stories episodes">
                    <ol className="st-list">
                      {EPISODES.map((ep) => {
                        const isLive = ep.status === 'live' && ep.slug in FILMS;
                        const isCurrent = ep.slug === episode.slug;
                        return (
                          <li key={ep.slug} className="st-item">
                            <button
                              type="button"
                              className="st-row"
                              data-live={isLive || undefined}
                              aria-current={isCurrent ? 'true' : undefined}
                              onClick={() => {
                                onSelect(ep.slug);
                                scrollToP(0);
                              }}
                            >
                              <span className="st-row-era">{ep.years.replace(/[—–]/g, '-')}</span>
                              <span className="st-row-body">
                                <span className="st-row-head">
                                  <span className="st-row-title">{ep.title}</span>
                                  {isCurrent ? (
                                    <span className="st-row-tag is-current">Playing</span>
                                  ) : !isLive ? (
                                    <span className="st-row-tag">In production</span>
                                  ) : (
                                    <svg className="st-row-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                      <path d="M3.5 8h9M8.5 3.5 13 8l-4.5 4.5" />
                                    </svg>
                                  )}
                                </span>
                                <span className="st-row-teaser">{ep.teaser}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </nav>

                  <div className="st-program-foot">
                    <div className="st-program-foot-copy">
                      <strong>2026 Wrapped</strong>
                      <span>Rip the 9-card Solana pack or scan any wallet read-only.</span>
                    </div>
                    <button type="button" className="px-btn px-btn-gold" onClick={onWrapped}>
                      Open 2026 Wrapped
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        );
      }}
    </ParallaxStage>
  );
}

function ComingNext({ episode, onFirst }: { episode: Episode; onFirst: () => void }) {
  return (
    <div className="st-card" style={{ ['--ep-accent' as string]: episode.accent }}>
      <svg className="st-card-sky" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <radialGradient id={`st-glow-${episode.slug}`} cx="0.5" cy="1" r="0.72">
            <stop offset="0" stopColor={episode.accent} stopOpacity="0.34" />
            <stop offset="1" stopColor={episode.accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1280" height="720" fill={`url(#st-glow-${episode.slug})`} />
        {STARS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#f4f1ea" opacity={0.22 + (i % 4) * 0.1} />
        ))}
        <path d="M0 610 Q 180 560 360 590 T 760 575 T 1280 585 V720 H0Z" fill="#1d1838" />
        <path d="M0 650 Q 240 615 520 640 T 1280 630 V720 H0Z" fill="#15122a" />
      </svg>
      <div className="st-card-body">
        <p className="st-card-title">{episode.title}</p>
        <p className="st-card-meta">
          Coming soon, powered by {episode.sources}
        </p>
        <button type="button" className="st-card-btn" onClick={onFirst}>
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M6 3.8 Q6 2.6 7.1 3.2 L16.2 9.1 Q17.1 9.7 16.2 10.3 L7.1 16.6 Q6 17.3 6 16.1Z" />
          </svg>
          Watch The Fastest Road
        </button>
      </div>
    </div>
  );
}

const STARS: ReadonlyArray<readonly [number, number, number]> = Array.from({ length: 46 }, (_, i) => {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return [Math.round(h(i) * 1280), Math.round(h(i + 99) * 520), 0.8 + h(i + 7) * 1.6] as const;
});
