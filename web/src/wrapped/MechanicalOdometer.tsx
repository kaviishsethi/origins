// MechanicalOdometer: the hero figure rolls into place on mechanical digit reels.
//
// Every digit of `value` gets a reel (0–9 twice, so each roll is a long, directional spin, never a short
// hop backwards); every other glyph ($ − + . , % K M B T, letters, spaces) is printed as-is. The reels
// settle right to left, the least significant digit first, on a slightly overshooting ease so they feel
// like they click into a detent. While spinning, each reel fades at its top and bottom edge. When the
// leftmost (last) reel lands, the reels are swapped for the exact literal `value` in the same line box and
// `onSettle` fires once. Screen readers get `value` once, from a visually hidden copy while rolling and the
// plain text after; the reels are aria-hidden so nobody hears "0123456789".

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement, type TransitionEvent } from 'react';

export interface MechanicalOdometerProps {
  /** Exact target string (e.g. '$146.51', '−14.8%', '$1.02T', '+251%', '2,701 RWAs', '~150ms', '376+'). */
  value: string;
  /** Whether to animate digit reels (false when reducedMotion or non-numeric hero like 'Solana 1.0'). */
  animate: boolean;
  /** Delay in ms before reels start rolling (synced to card flip apex). */
  delayMs?: number;
  /** Inline CSS font-size (e.g. from heroSize()). */
  fontSize: string;
  /** Optional callback fired once when the reels settle (for subtle odometer tick SFX). */
  onSettle?: () => void;
  className?: string;
}

/** Reel cell height, in em. Window, cells and static glyphs share it so every glyph sits on one line. */
const CELL_EM = 1.15;
/** Cells on the strip: 0–9 twice. A digit lands in the second run, so it always rolls a full turn+. */
const STRIP = 20;
const EASE = 'cubic-bezier(0.22, 1.08, 0.36, 1)';
/** Base roll time, plus a little more per column so the left digits travel visibly further. */
const BASE_MS = 900;
const COLUMN_MS = 70;
/** Start offset between adjacent columns, right to left. */
const STAGGER_MS = 40;

type Glyph = { kind: 'digit'; digit: number; column: number } | { kind: 'static'; char: string };

function parse(value: string): Glyph[] {
  const chars = Array.from(value);
  let column = chars.filter((c) => c >= '0' && c <= '9').length;
  return chars.map((char) => {
    if (char >= '0' && char <= '9') {
      column -= 1; // 0 = rightmost (least significant) digit
      return { kind: 'digit', digit: Number(char), column };
    }
    return { kind: 'static', char };
  });
}

const SR_ONLY: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/** Edge fade on each reel while it spins, so entering and exiting digits dissolve instead of clipping. */
const REEL_MASK = 'linear-gradient(180deg, transparent 0%, #000 22%, #000 78%, transparent 100%)';
/** Grace after the computed roll time before the fallback settles (a missed transitionend, a hidden tab). */
const SETTLE_GRACE_MS = 250;

/**
 * One box for every glyph: digit cells, static glyphs and the settled text all sit in a CELL_EM-tall line
 * box with the same line-height, so nothing drifts vertically and the settled frame does not jump.
 */
function rootStyle(fontSize: string): CSSProperties {
  return {
    fontSize,
    fontVariantNumeric: 'tabular-nums',
    display: 'inline-flex',
    alignItems: 'center',
    height: `${CELL_EM}em`,
    lineHeight: CELL_EM,
    verticalAlign: 'top',
    whiteSpace: 'nowrap',
    position: 'relative',
  };
}

const GLYPH_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  height: `${CELL_EM}em`,
  lineHeight: CELL_EM,
  whiteSpace: 'pre',
};

export function MechanicalOdometer({
  value,
  animate,
  delayMs = 0,
  fontSize,
  onSettle,
  className,
}: MechanicalOdometerProps): ReactElement {
  const glyphs = useMemo(() => parse(value), [value]);
  const digitCount = glyphs.reduce((n, g) => n + (g.kind === 'digit' ? 1 : 0), 0);
  const rolling = animate && digitCount > 0;

  // Reels mount at 0, then arm on the next frame so the transform transition actually runs.
  // `armedFor` / `settledFor` name the value they apply to, so a new value starts back at 0 on its first frame.
  const [armedFor, setArmedFor] = useState<string | null>(null);
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const armed = armedFor === value;
  const settled = settledFor === value;
  const settleRef = useRef(onSettle);
  settleRef.current = onSettle;
  const firedFor = useRef<string | null>(null);

  // Runs once per value, from whichever comes first: the leftmost reel's transitionend or the fallback timer.
  const settle = useCallback(() => {
    if (firedFor.current === value) return;
    firedFor.current = value;
    setSettledFor(value);
    settleRef.current?.();
  }, [value]);

  useEffect(() => {
    if (!rolling) {
      // Stopped (card left, motion turned off): the next roll starts from 0 and settles, and fires, again.
      firedFor.current = null;
      setArmedFor(null);
      setSettledFor(null);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setArmedFor(value));
    });
    // The leftmost column starts last and rolls longest: it settles last.
    const last = digitCount - 1;
    const total = delayMs + last * STAGGER_MS + BASE_MS + last * COLUMN_MS + SETTLE_GRACE_MS;
    const timer = window.setTimeout(settle, total);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [rolling, value, delayMs, digitCount, settle]);

  const extra = className ? ` ${className}` : '';

  if (!rolling) {
    return (
      <strong className={`wr-odo is-static${extra}`} style={{ fontSize, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </strong>
    );
  }

  // Settled: the exact literal value in the reels' own box. No reel DOM, no edge mask.
  if (settled) {
    return (
      <strong className={`wr-odo is-settled${extra}`} style={rootStyle(fontSize)}>
        {value}
      </strong>
    );
  }

  const lastColumn = digitCount - 1;
  return (
    <strong className={`wr-odo is-rolling${extra}`} aria-label={value} style={rootStyle(fontSize)}>
      <span style={SR_ONLY}>{value}</span>
      {glyphs.map((g, i) =>
        g.kind === 'static' ? (
          <span key={i} className="wr-odo-glyph" aria-hidden="true" style={GLYPH_STYLE}>
            {g.char}
          </span>
        ) : (
          <Reel
            key={i}
            digit={g.digit}
            column={g.column}
            armed={armed}
            delayMs={delayMs}
            onLanded={g.column === lastColumn ? settle : undefined}
          />
        ),
      )}
    </strong>
  );
}

function Reel({
  digit,
  column,
  armed,
  delayMs,
  onLanded,
}: {
  digit: number;
  column: number;
  armed: boolean;
  delayMs: number;
  onLanded?: () => void;
}): ReactElement {
  const index = 10 + digit;
  const delay = delayMs + column * STAGGER_MS;
  const dur = BASE_MS + column * COLUMN_MS;
  const y = armed ? -(index / STRIP) * 100 : 0;
  return (
    <span
      className="wr-odo-reel"
      aria-hidden="true"
      style={{
        display: 'inline-block',
        position: 'relative',
        height: `${CELL_EM}em`,
        lineHeight: CELL_EM,
        overflow: 'hidden',
        maskImage: REEL_MASK,
        WebkitMaskImage: REEL_MASK,
      }}
    >
      <span
        className="wr-odo-strip"
        onTransitionEnd={
          onLanded && armed
            ? (e: TransitionEvent<HTMLSpanElement>) => {
                if (e.target === e.currentTarget && e.propertyName === 'transform') onLanded();
              }
            : undefined
        }
        style={
          {
            '--odo-y': `${y}%`,
            '--odo-delay': `${delay}ms`,
            '--odo-dur': `${dur}ms`,
            display: 'flex',
            flexDirection: 'column',
            transform: 'translateY(var(--odo-y))',
            transition: armed ? `transform var(--odo-dur) ${EASE} var(--odo-delay)` : 'none',
            willChange: 'transform',
          } as CSSProperties
        }
      >
        {Array.from({ length: STRIP }, (_, k) => (
          <span key={k} className="wr-odo-cell" style={{ display: 'block', height: `${CELL_EM}em`, textAlign: 'center' }}>
            {k % 10}
          </span>
        ))}
      </span>
    </span>
  );
}
