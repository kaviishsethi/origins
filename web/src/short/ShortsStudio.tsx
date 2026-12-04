// `/shorts`: Live Shorts. One cinema stage, the selected episode's title block with the funnel to
// 2026 Wrapped, and the five sector episodes as a clean linear strip. Episode 01 plays on the shared
// film engine; upcoming episodes show a quiet title card until their films ship.

import { Suspense, lazy } from 'react';
import { EPISODES, type Episode } from './episodes.ts';
import './studio.css';

// The film engine and Episode 01 load with the page that plays them.
const GreatFilterEpisode = lazy(() => import('./episodes/greatFilter/GreatFilterEpisode.tsx').then((m) => ({ default: m.GreatFilterEpisode })));

const pad2 = (n: number) => String(n).padStart(2, '0');

export function ShortsStudio({ episode, onSelect, onWrapped }: { episode: Episode; onSelect: (slug: string) => void; onWrapped: () => void }) {
  const live = episode.status === 'live';
  return (
    <main className="st-app">
      <div className="st-stage" data-live={live || undefined}>
        {live ? (
          <Suspense fallback={<div className="st-loading" aria-hidden />}>
            <GreatFilterEpisode />
          </Suspense>
        ) : (
          <ComingNext episode={episode} onFirst={() => onSelect(EPISODES[0].slug)} />
        )}
      </div>

      <section className="st-info" aria-labelledby="st-title">
        <div className="st-copy">
          <h1 id="st-title">{episode.title}</h1>
          <p className="st-teaser">
            <span className="st-sector-inline">{episode.sector}</span>
            <span className="st-sep" aria-hidden>·</span>
            {episode.teaser}
          </p>
        </div>
        <button type="button" className="st-cta" onClick={onWrapped}>
          Open 2026 Wrapped <span aria-hidden>→</span>
        </button>
      </section>

      <nav className="st-rail" aria-label="Episodes">
        <ol>
          {EPISODES.map((ep) => {
            const isLive = ep.status === 'live';
            return (
              <li key={ep.slug}>
                <button
                  type="button"
                  className="st-ep"
                  data-live={isLive || undefined}
                  aria-current={ep.slug === episode.slug ? 'true' : undefined}
                  onClick={() => onSelect(ep.slug)}
                  style={{ ['--ep-accent' as string]: ep.accent }}
                >
                  <span className="st-ep-num">{pad2(ep.number)}</span>
                  <span className="st-ep-text">
                    <span className="st-ep-title">
                      {ep.title}
                      {isLive && (
                        <svg className="st-play-mark" viewBox="0 0 12 12" aria-label="Playable">
                          <path d="M3 2.2 L10 6 L3 9.8 Z" />
                        </svg>
                      )}
                    </span>
                    <span className="st-ep-sector">{ep.sector}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </main>
  );
}

/** Quiet stage card for an upcoming episode. */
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
          <circle key={i} cx={x} cy={y} r={r} fill="#fff3df" opacity={0.22 + (i % 4) * 0.1} />
        ))}
        <path d="M0 610 Q 180 560 360 590 T 760 575 T 1280 585 V720 H0Z" fill="#1d1838" />
        <path d="M0 650 Q 240 615 520 640 T 1280 630 V720 H0Z" fill="#15122a" />
      </svg>
      <div className="st-card-body">
        <p className="st-card-title">{episode.title}</p>
        <p className="st-card-meta">
          Episode {pad2(episode.number)} · Coming soon · {episode.sources}
        </p>
        <button type="button" className="st-card-btn" onClick={onFirst}>
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M6 3.8 Q6 2.6 7.1 3.2 L16.2 9.1 Q17.1 9.7 16.2 10.3 L7.1 16.6 Q6 17.3 6 16.1Z" />
          </svg>
          Watch Episode 01
        </button>
      </div>
    </div>
  );
}

/** A fixed scatter of stars (x, y, r) so every upcoming card shares one sky. */
const STARS: ReadonlyArray<readonly [number, number, number]> = Array.from({ length: 46 }, (_, i) => {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return [Math.round(h(i) * 1280), Math.round(h(i + 99) * 520), 0.8 + h(i + 7) * 1.6] as const;
});
