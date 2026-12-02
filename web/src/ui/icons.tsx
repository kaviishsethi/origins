// Origins shared UI icons. Outfit has no arrow, close or external-link glyphs, and a system-font
// fallback for a typed symbol forces a layout pass on first paint, so every UI icon is drawn here:
// one stroke recipe, inheriting `currentColor`, hidden from assistive tech (the control carries the label).

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

type IconProps = { className?: string };

/** A 14px close X. */
export function CloseIcon({ className }: IconProps) {
  return (
    <svg {...STROKE} width="14" height="14" viewBox="0 0 14 14" className={className}>
      <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
    </svg>
  );
}

/** A 13px arrow, pointing right by default. */
export function ArrowIcon({ dir = 'right', className = 'origins-arrow' }: IconProps & { dir?: 'left' | 'right' }) {
  return (
    <svg {...STROKE} width="13" height="13" viewBox="0 0 13 13" className={className}>
      <path d={dir === 'right' ? 'M2 6.5h9M7.5 3l3.5 3.5L7.5 10' : 'M11 6.5H2M5.5 3L2 6.5 5.5 10'} />
    </svg>
  );
}

/** A 13px "opens elsewhere" arrow, up and to the right. */
export function ExternalLinkIcon({ className }: IconProps) {
  return (
    <svg {...STROKE} width="13" height="13" viewBox="0 0 14 14" className={className}>
      <path d="M5 3h6v6M11 3L3.5 10.5" />
    </svg>
  );
}
