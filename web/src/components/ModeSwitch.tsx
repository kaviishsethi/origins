// The one top-level switch between Origins' three views: Solana's history, the Data Worlds and your
// wallet's life. Every view mounts this same pill so moving between them feels like one app.

export type AppMode = 'solana' | 'lab' | 'wallet';

const MODES: ReadonlyArray<{ id: AppMode; label: string; short: string }> = [
  { id: 'solana', label: 'Solana History', short: 'History' },
  { id: 'lab', label: 'Data Worlds', short: 'Worlds' },
  { id: 'wallet', label: 'Your Wallet', short: 'Wallet' },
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
