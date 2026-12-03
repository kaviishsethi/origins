// The frame both Biome stories share: the top bar (brand, chapter chips, the way home), the progress
// rail, the cover, each chapter's sticky graphic with its scroll steps and its numbers drawer, the
// closing bridge and the one data credit in the footer.

import { isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import markUrl from '../../art/gecko/mark.svg';
import { Attribution } from '../../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../../components/ModeSwitch.tsx';
import { useViewport } from '../../hooks/useViewport.ts';
import { ThemeContext, type StoryTheme } from './biomeTheme.ts';
import { EmptyState, NumbersDrawer } from './Charts.tsx';
import { Scenery } from './Scenery.tsx';
import { useActiveStep, useScrollProgress } from './useScrolly.ts';
import './biome.css';

export interface ChapterMeta {
  id: string;
  label: string;
}

export function StoryShell({
  theme,
  storyName,
  chapters,
  onNavigate,
  footer,
  scenery = true,
  children,
}: {
  theme: StoryTheme;
  storyName: string;
  chapters: readonly ChapterMeta[];
  onNavigate: (mode: AppMode) => void;
  /** Open-data links for this story. */
  footer: ReactNode;
  /** The panning landscape; off for a story that draws its own world. */
  scenery?: boolean;
  children: ReactNode;
}) {
  const { reducedMotion, desktop } = useViewport();
  const scroller = useRef<HTMLDivElement>(null);
  const progress = useScrollProgress(scroller);
  const current = useCurrentChapter(chapters);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  return (
    <ThemeContext.Provider value={theme}>
      <div className={`bs${theme.id === 'rwa' ? ' bs--rwa' : ''}`} ref={scroller}>
        {scenery && <Scenery theme={theme} scroller={scroller} tint={theme.accents[Math.max(0, chapters.findIndex((c) => c.id === current)) % theme.accents.length]} />}
        <div className="bs-stars" aria-hidden />
        <div className="bs-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden />
        <header className="bs-top">
          <div className="bs-brand">
            <img src={markUrl} alt="" />
            <span>
              Biome · {storyName}
              <small>
                <Attribution variant="compact" />
              </small>
            </span>
          </div>
          <nav className="bs-top-mid" aria-label="Chapters">
            {chapters.map((c) => (
              <button key={c.id} type="button" className="bs-chip" aria-current={current === c.id} onClick={() => go(c.id)}>
                {c.label}
              </button>
            ))}
          </nav>
          <ModeSwitch mode="lab" onNavigate={onNavigate} compact={!desktop} />
        </header>
        <main>{children}</main>
        <footer className="bs-footer">
          <span>
            <Attribution variant="footer" /> · protocol totals by DeFiLlama
          </span>
          <span>{footer}</span>
        </footer>
      </div>
    </ThemeContext.Provider>
  );
}

function useCurrentChapter(chapters: readonly ChapterMeta[]): string {
  const [id, setId] = useState(chapters[0]?.id ?? '');
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setId(e.target.id);
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    chapters.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [chapters]);
  return id;
}

export function Cover({ kicker, title, lede, art }: { kicker: string; title: string; lede: ReactNode; art: ReactNode }) {
  return (
    <section className="bs-cover" aria-label="Introduction">
      <div className="bs-cover-inner">
        {art}
        <p className="bs-kicker">{kicker}</p>
        <h1>{title}</h1>
        <p className="bs-lede">{lede}</p>
        <p className="bs-scroll-cue">Scroll to begin</p>
      </div>
    </section>
  );
}

export function Chapter({
  id,
  n,
  kicker,
  question,
  graphic,
  steps,
  numbers,
  stepKey,
}: {
  id: string;
  n: number;
  kicker: string;
  question: string;
  graphic: (step: number) => ReactNode;
  steps: ReactNode[];
  /** The tables behind the chapter; null hides the button. */
  numbers: ReactNode | null;
  stepKey: unknown;
}) {
  const [ref, step] = useActiveStep<HTMLDivElement>(stepKey);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const g = graphic(step);
  const sceneKey = useSceneKey(g);
  return (
    <section id={id} className="bs-chapter" aria-labelledby={`${id}-q`}>
      <div className="bs-scrolly">
        <div ref={ref} className="bs-steps">
          {/* The question rides over the chapter's first graphic instead of taking a screen of its own. */}
          <div className="bs-chapter-head">
            <p className="bs-kicker">
              Chapter {n} · {kicker}
            </p>
            <h2 id={`${id}-q`}>{question}</h2>
          </div>
          {steps.map((s, i) => (
            <div key={i} className={`bs-step${i === step ? ' is-active' : ''}`} data-step={i}>
              <div className="bs-step-card">{s}</div>
            </div>
          ))}
        </div>
        <div className="bs-sticky">
          {numbers && (
            <button type="button" className="bs-numbers-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M2.5 13.5h11M4.5 11V7M8 11V3.5M11.5 11V6" />
              </svg>
              See the numbers
            </button>
          )}
          <div className="bs-graphic">
            <div key={sceneKey} className="bs-scene">
              {g}
            </div>
          </div>
        </div>
      </div>
      {numbers && (
        <NumbersDrawer open={open} onClose={close} title={`The numbers · ${kicker}`}>
          {numbers}
        </NumbersDrawer>
      )}
    </section>
  );
}

/**
 * A key that changes only when the graphic becomes a different kind of chart, so a swap crossfades
 * while the same chart (the dot field, bars with new rows) morphs in place.
 */
function useSceneKey(g: ReactNode): number {
  const last = useRef<unknown>(null);
  const n = useRef(0);
  const kind = isValidElement(g) ? g.type : g === null || g === undefined || g === false ? null : 'text';
  if (kind !== last.current) {
    last.current = kind;
    n.current += 1;
  }
  return n.current;
}

export function Bridge({ id, n, art, question, lede, cta, onCta, alt }: { id: string; n: number; art: ReactNode; question: string; lede: string; cta: string; onCta: () => void; alt?: { label: string; onClick: () => void } }) {
  return (
    <section id={id} className="bs-bridge" aria-labelledby={`${id}-q`}>
      <div>
        {art}
        <p className="bs-kicker" style={{ marginTop: 26 }}>
          Chapter {n} · You
        </p>
        <h2 id={`${id}-q`}>{question}</h2>
        <p className="bs-lede">{lede}</p>
        <button type="button" className="bs-cta" onClick={onCta}>
          {cta}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" />
          </svg>
        </button>
        {alt && (
          <button type="button" className="bs-bridge-alt" onClick={alt.onClick}>
            {alt.label}
          </button>
        )}
      </div>
    </section>
  );
}

/** A feed that failed or is still loading, in a chapter's step. */
export function Unavailable({ loading, error, retry, what }: { loading: boolean; error: string | null; retry: () => void; what: string }) {
  if (loading) return <p className="bs-fine">Loading {what}…</p>;
  return (
    <EmptyState title={`The ${what} could not load.`}>
      {error ?? 'The data source did not answer.'}{' '}
      <button type="button" className="bs-chip" onClick={retry}>
        Try again
      </button>
    </EmptyState>
  );
}
