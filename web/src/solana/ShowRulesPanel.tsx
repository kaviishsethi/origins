// Origins ShowRulesPanel — "Show the rules" (GLOSSARY.md).
//
// A non-blocking floating dock: no backdrop, so the world keeps scrolling while you tune. It shows
// exactly the sliders that move chapter boundaries (ERA_SLIDERS in shared/eras.ts); the parent re-runs
// detectEras() live on every change and draws the thresholds on the ground. One on/off state lives
// in the parent: this panel is open exactly when the overlay is on.

import { useEffect } from 'react';
import { ERA_SLIDERS } from '../../../shared/eras.ts';
import type { EraThresholds } from '../../../shared/types.ts';
import { RULE_COLORS } from '../world/WorldScene.tsx';
import { CloseIcon } from './ShortcutOverlay.tsx';

export interface ShowRulesPanelProps {
  open: boolean;
  onClose: () => void;
  thresholds: EraThresholds;
  onChange: (next: EraThresholds) => void;
  onReset: () => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const days = (v: number) => `${Math.round(v)} days`;

/** How each slider prints its value. */
const FORMAT: Partial<Record<keyof EraThresholds, (v: number) => string>> = {
  asteroidDrawdown: (v) => `−${Math.round(v * 100)}%`,
  asteroidWindowDays: days,
  iceAgeBelowHigh: pct,
  iceAgeMinDays: days,
  cambrianReturn90d: (v) => `+${Math.round(v * 100).toLocaleString('en-US')}%`,
  minEraDays: days,
};

export function ShowRulesPanel({ open, onClose, thresholds, onChange, onReset }: ShowRulesPanelProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const legend = [
    { swatch: 'line', color: '#fff', label: 'Running all-time high' },
    { swatch: 'dot', color: '#fff', label: `Decline line (${pct(thresholds.iceAgeBelowHigh)} of the high)` },
    { swatch: 'band', color: RULE_COLORS.crash, label: `Crash of at least ${pct(thresholds.asteroidDrawdown)} in ${Math.round(thresholds.asteroidWindowDays)}d` },
    { swatch: 'band', color: RULE_COLORS.surge, label: `90-day surge of at least ${FORMAT.cambrianReturn90d!(thresholds.cambrianReturn90d)}` },
    { swatch: 'band', color: RULE_COLORS.storm, label: 'Storm (high volatility)' },
  ];

  return (
    <aside className="origins-rules" aria-label="Show the rules">
      <div className="origins-drawer-head">
        <div>
          <p className="origins-kicker">Show the rules</p>
          <h2>Chapter thresholds</h2>
        </div>
        <button className="origins-icon-btn" onClick={onClose} aria-label="Hide the rules">
          <CloseIcon />
        </button>
      </div>

      <p className="origins-sub">Slide one and the chapters are re-cut from CoinGecko data, live. Keep scrolling to watch.</p>

      <div className="origins-sliders">
        {ERA_SLIDERS.map((s) => {
          const v = thresholds[s.key];
          const fmt = FORMAT[s.key] ?? ((x: number) => String(x));
          return (
            <label className="origins-slider" key={s.key}>
              <span className="origins-slider-head">
                <span>{s.label}</span>
                <span className="origins-slider-val">{fmt(v)}</span>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={v}
                onChange={(e) => onChange({ ...thresholds, [s.key]: Number(e.target.value) })}
              />
            </label>
          );
        })}
      </div>

      <ul className="origins-rules-legend">
        {legend.map((l) => (
          <li key={l.label}>
            <i
              className={`origins-swatch origins-swatch-${l.swatch}`}
              style={{ color: l.color, background: l.swatch === 'band' ? l.color : undefined }}
            />
            {l.label}
          </li>
        ))}
      </ul>

      <button className="origins-btn origins-btn-ghost origins-btn-sm" onClick={onReset}>
        Reset to defaults
      </button>
    </aside>
  );
}
