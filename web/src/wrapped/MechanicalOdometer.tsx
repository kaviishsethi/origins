// MechanicalOdometer: smooth, single-baseline tabular count-up for Wrapped hero numbers.
//
// Eases the numeric portion of `value` cleanly to its exact target on a single text baseline with
// `font-variant-numeric: tabular-nums` (zero vertical digit clipping or staggered column jitter),
// then locks to the exact literal `value` and fires `onSettle` once.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';

export interface MechanicalOdometerProps {
  /** Exact target string (e.g. '$12.1B', '$1.01T', '1,137', '18.8M SOL', '2,700 RWAs', '~150ms'). */
  value: string;
  /** Whether to animate the count-up (false when reducedMotion or non-numeric hero like 'Solana 1.0'). */
  animate: boolean;
  /** Delay in ms before counting starts. */
  delayMs?: number;
  /** Inline CSS font-size (e.g. from heroSize()). */
  fontSize: string;
  /** Optional callback fired once when the counter settles. */
  onSettle?: () => void;
  className?: string;
}

const DURATION_MS = 440;

interface ParsedNumber {
  prefix: string;
  target: number;
  decimals: number;
  commas: boolean;
  suffix: string;
}

function parseNumeric(value: string): ParsedNumber | null {
  const m = /^(.*?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(value);
  if (!m) return null;
  const [, prefix, raw, suffix] = m;
  const target = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(target)) return null;
  const dot = raw.indexOf('.');
  return {
    prefix,
    target,
    decimals: dot >= 0 ? raw.length - dot - 1 : 0,
    commas: raw.includes(','),
    suffix,
  };
}

function formatPart(n: number, parsed: ParsedNumber): string {
  const fixed = n.toFixed(parsed.decimals);
  if (!parsed.commas) return `${parsed.prefix}${fixed}${parsed.suffix}`;
  const [intPart, decPart] = fixed.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined
    ? `${parsed.prefix}${withCommas}.${decPart}${parsed.suffix}`
    : `${parsed.prefix}${withCommas}${parsed.suffix}`;
}

export function MechanicalOdometer({
  value,
  animate,
  delayMs = 0,
  fontSize,
  onSettle,
  className,
}: MechanicalOdometerProps): ReactElement {
  const parsed = useMemo(() => parseNumeric(value), [value]);
  const rolling = animate && parsed !== null && parsed.target > 0;
  const [display, setDisplay] = useState(value);
  const [settled, setSettled] = useState(!rolling);
  const onSettleRef = useRef(onSettle);
  onSettleRef.current = onSettle;

  useEffect(() => {
    if (!rolling || !parsed) {
      setDisplay(value);
      setSettled(true);
      return;
    }
    let raf = 0;
    let timer = 0;
    let cancelled = false;
    const startVal = parsed.target * 0.25;
    setSettled(false);
    setDisplay(formatPart(startVal, parsed));

    const begin = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const p = Math.min(1, (now - t0) / DURATION_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        if (p >= 1) {
          setDisplay(value);
          setSettled(true);
          onSettleRef.current?.();
          return;
        }
        setDisplay(formatPart(startVal + (parsed.target - startVal) * eased, parsed));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    if (delayMs > 0) timer = window.setTimeout(begin, delayMs);
    else begin();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, rolling, parsed, delayMs]);

  const extra = className ? ` ${className}` : '';
  const style: CSSProperties = {
    fontSize,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  };

  return (
    <strong
      className={`wr-odo ${!rolling ? 'is-static' : settled ? 'is-settled' : 'is-rolling'}${extra}`}
      style={style}
    >
      {display}
    </strong>
  );
}
