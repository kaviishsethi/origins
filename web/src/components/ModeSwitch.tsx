// The one top-level switch between Origins' three views: Solana's life, the Extinction Lab and your
// wallet's life. Every view mounts this same pill so moving between them feels like one app.

export type AppMode = 'solana' | 'lab' | 'wallet';

const MODES: ReadonlyArray<{ id: AppMode; label: string; short: string }> = [
  { id: 'solana', label: 'Solana’s life', short: 'Solana' },
  { id: 'lab', label: 'Extinction Lab', short: 'Lab' },
  { id: 'wallet', label: 'Your wallet', short: 'Wallet' },
];

export function ModeSwitch({
  mode,
  onNavigate,
  compact = false,
}: {
  mode: AppMode;
  onNavigate: (mode: AppMode) => void;
  /** Short labels for the phone top bar. */
  compact?: boolean;
}) {
  return (
    <nav className={`origins-switch${compact ? ' origins-switch-compact' : ''}`} aria-label="Origins views">
      {MODES.map((m) => {
        const on = m.id === mode;
        return (
          <button
            key={m.id}
            type="button"
            className={on ? 'origins-switch-on' : undefined}
            aria-current={on ? 'page' : undefined}
            onClick={(e) => {
              // Never let the stage's tap-to-advance handlers see this click.
              e.stopPropagation();
              if (!on) onNavigate(m.id);
            }}
          >
            {compact ? m.short : m.label}
          </button>
        );
      })}
    </nav>
  );
}
