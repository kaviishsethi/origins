// The story's one creature: a token as a small soft organism. Flat body with a soft gradient, a
// rim light, two eyes; when it stops trading its colour drains and its eyes close. No mouth, no limbs.

import { useId } from 'react';
import { useStoryTheme } from './biomeTheme.ts';

export function Organism({
  color,
  size = 64,
  alive = true,
  shell = false,
  look = 0,
  breathe = true,
}: {
  color: string;
  size?: number;
  alive?: boolean;
  /** A tokenized stock: the same creature wearing a ring (it is backed by a real share). */
  shell?: boolean;
  /** Pupils glance left (−1) to right (1). */
  look?: number;
  breathe?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const theme = useStoryTheme();
  const body = alive ? color : theme.faint;
  const px = 2.2 * look;
  return (
    <svg className="bs-organism" width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id={`b${id}`} cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" stopOpacity={alive ? 0.5 : 0.18} />
          <stop offset="0.35" stopColor={body} stopOpacity={alive ? 1 : 0.55} />
          <stop offset="1" stopColor={body} stopOpacity={alive ? 0.75 : 0.35} />
        </radialGradient>
        <radialGradient id={`g${id}`}>
          <stop offset="0" stopColor={body} stopOpacity={alive ? 0.45 : 0} />
          <stop offset="1" stopColor={body} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="56" r="48" fill={`url(#g${id})`} />
      <g className={breathe && alive ? 'bs-breathe' : undefined}>
        {shell && <path d="M6 62 A44 11 0 0 1 94 62" fill="none" stroke="#eef1ff" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />}
        <path d="M50 22 C74 22, 86 44, 86 62 C86 78, 70 86, 50 86 C30 86, 14 78, 14 62 C14 44, 26 22, 50 22 Z" fill={`url(#b${id})`} />
        <path d="M30 34 C36 28, 44 26, 50 26" stroke="#ffffff" strokeOpacity={alive ? 0.55 : 0.2} strokeWidth="3" strokeLinecap="round" fill="none" />
        {alive ? (
          <>
            <ellipse cx="39" cy="56" rx="7" ry="8.5" fill="#ffffff" />
            <ellipse cx="61" cy="56" rx="7" ry="8.5" fill="#ffffff" />
            <circle cx={40 + px} cy="57.5" r="3.6" fill={theme.space0} />
            <circle cx={62 + px} cy="57.5" r="3.6" fill={theme.space0} />
          </>
        ) : (
          <>
            <path d="M33 58 Q39 62 45 58" stroke={theme.space0} strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M55 58 Q61 62 67 58" stroke={theme.space0} strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        )}
        {/* A tokenized share wears a ring, like a small planet: the half in front of the body. */}
        {shell && <path d="M6 62 A44 11 0 0 0 94 62" fill="none" stroke="#eef1ff" strokeOpacity="0.8" strokeWidth="2.5" strokeLinecap="round" />}
      </g>
    </svg>
  );
}
