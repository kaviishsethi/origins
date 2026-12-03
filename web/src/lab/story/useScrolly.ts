// Scrollytelling without a library: an IntersectionObserver watches a band across the middle of the
// viewport and reports which step of a chapter is in it (the scrollama pattern). Reading is never
// blocked: steps are plain document flow, the graphic only listens.

import { useEffect, useRef, useState } from 'react';

/** The step (0-based) whose card crosses the viewport's middle; steps carry `data-step`. */
/** `key` re-collects the steps when a chapter's content changes (e.g. its data arrives). */
export function useActiveStep<T extends HTMLElement>(key: unknown = null): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const steps = Array.from(root.querySelectorAll<HTMLElement>('[data-step]'));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.step) || 0);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    steps.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [key]);
  return [ref, step];
}

/** True while the element is on screen (used to pause canvas animation off-screen). */
export function useOnScreen<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '10% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, on];
}

/** Scroll progress through a scroll container, 0–1, for the top rail. */
export function useScrollProgress(ref: React.RefObject<HTMLElement | null>): number {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = el.scrollHeight - el.clientHeight;
        setP(max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
      });
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref]);
  return p;
}
