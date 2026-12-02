// The way home from any of Origins' three worlds: one "← All Worlds · <world>" pill in every world's
// top bar. It rises the camera back out to the Universe (`/`), where the three worlds float.

export type AppMode = 'hub' | 'solana' | 'wallet' | 'lab';

const NAMES: Record<Exclude<AppMode, 'hub'>, { label: string; short: string }> = {
  solana: { label: 'Solana’s Life', short: 'Life' },
  wallet: { label: 'Solana Wrapped', short: 'Wrapped' },
  lab: { label: 'Data Biome', short: 'Biome' },
};

export function ModeSwitch({
  mode,
  onNavigate,
  compact = false,
}: {
  /** The world this pill sits in. */
  mode: Exclude<AppMode, 'hub'>;
  onNavigate: (mode: AppMode) => void;
  /** Short labels for the phone top bar. */
  compact?: boolean;
}) {
  const name = NAMES[mode];
  return (
    <nav className={`origins-switch${compact ? ' origins-switch-compact' : ''}`} aria-label="Origins worlds">
      <button
        type="button"
        className="origins-worlds-back"
        aria-label={`All worlds (now in ${name.label})`}
        onClick={(e) => {
          // Never let the stage's tap-to-advance handlers see this click.
          e.stopPropagation();
          onNavigate('hub');
        }}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" />
        </svg>
        <span className="origins-worlds-all">{compact ? 'Worlds' : 'All Worlds'}</span>
        <span className="origins-worlds-sep" aria-hidden />
        <span className="origins-worlds-here">{compact ? name.short : name.label}</span>
      </button>
    </nav>
  );
}
