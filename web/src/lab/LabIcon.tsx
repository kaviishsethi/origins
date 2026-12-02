/** A 16 px line icon for the Lab's action pills; `d` is one stroked path on a 24-unit grid. */
export function LabIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export const ICONS = {
  save: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  embed: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  csv: 'M6 3h9l4 4v14H6zM9 13h7M9 17h7',
  json: 'M8 4c-2 0-2 2-2 4s-1 4-3 4c2 0 3 2 3 4s0 4 2 4M16 4c2 0 2 2 2 4s1 4 3 4c-2 0-3 2-3 4s0 4-2 4',
  dispatch: 'M4 5h16v14H4zM4 9h16M8 13h8M8 16h5',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
} as const;

const SUN_RAYS = 'M8 1.4V3M8 13v1.6M1.4 8H3M13 8h1.6M3.33 3.33l1.13 1.13M11.54 11.54l1.13 1.13M3.33 12.67l1.13-1.13M11.54 4.46l1.13-1.13';
const MOON = 'M14 8.53A6 6 0 1 1 7.47 2a4.67 4.67 0 0 0 6.53 6.53z';

/**
 * Sun or crescent for the NYSE open/closed sky. Drawn, never typed: the Unicode sun and moon (U+2600, U+263E) are not in Outfit, and the
 * browser's fallback into a system symbol font cost ~90 ms of layout on the first toggle at 4× CPU.
 * `x`/`y` place it when nested inside an SVG scene.
 */
export function SkyIcon({ day, x, y }: { day: boolean; x?: number; y?: number }) {
  return (
    <svg className="lab-sky-icon" viewBox="0 0 16 16" width="14" height="14" x={x} y={y} aria-hidden="true" fill="currentColor">
      {day ? (
        <>
          <circle cx="8" cy="8" r="3.2" />
          <path d={SUN_RAYS} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <path d={MOON} />
      )}
    </svg>
  );
}

/**
 * Drawn arrows for nav pills, CTAs and steppers. The Unicode arrows (U+2190, U+2192) and guillemets are not in Outfit, so typing them
 * fell back to a system font with its own weight and baseline; these inherit `currentColor` and sit on the text's centre line.
 */
function Arrow({ d }: { d: string }) {
  return (
    <svg className="lab-arrow" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export const ArrowLeftIcon = () => <Arrow d="M13 8H3M7.5 3.5 3 8l4.5 4.5" />;
export const ArrowRightIcon = () => <Arrow d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" />;
