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
