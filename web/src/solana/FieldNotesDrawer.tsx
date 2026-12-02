// Origins FieldNotesDrawer — the stats card for one chapter (GLOSSARY.md "Field notes").
//
// The chapter's hero stat leads; then return, maximum drawdown, days, best and worst week, volatility
// and the share of its tokens still alive. Every number comes from the detected era, never baked in.
// Save PNG and Copy embed let any chapter's notes leave the site.

import { useEffect } from 'react';
import type { DetectedEra, WorldData } from '../../../shared/types.ts';
import { fmtCompactUsd, fmtDateStr, fmtPct, fmtUsd } from '../world/terrain.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';
import { exportEraFieldNotesPng } from '../export/mediaCards.ts';
import { CloseIcon } from './ShortcutOverlay.tsx';
import { embedSnippet, saveLabel, useCopy, useSave } from '../lab/share.ts';

export interface FieldNotesDrawerProps {
  era: DetectedEra | null;
  world: WorldData;
  open: boolean;
  onClose: () => void;
}

export function FieldNotesDrawer({ era, world, open, onClose }: FieldNotesDrawerProps) {
  const save = useSave();
  const { copied, failed, copy } = useCopy();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!era || !open) return null;

  const f = era.fieldNotes;
  const premarket = era.startIndex < 0;
  const rows: Array<[string, string]> = premarket
    ? [['Days', `${f.days}`]]
    : [
        ['Return', fmtPct(f.returnPct)],
        ['Max drawdown', `−${f.maxDrawdownPct.toFixed(1)}%`],
        ['Days', `${f.days}`],
        ['Start to end', `${fmtUsd(f.startPrice)} to ${fmtUsd(f.endPrice)}`],
        ['Peak', `${fmtUsd(f.peakPrice)} · ${fmtDateStr(f.peakDate)}`],
        ['Trough', `${fmtUsd(f.troughPrice)} · ${fmtDateStr(f.troughDate)}`],
        ['Best week', fmtPct(f.bestWeekPct)],
        ['Worst week', fmtPct(f.worstWeekPct)],
        ['Avg daily volume', fmtCompactUsd(f.avgDailyVolumeUsd)],
        // volatility30dAvg is annualized as a fraction (1.63 = 163%).
        ['30-day volatility', `${Math.round(f.volatility30dAvg * 100)}%`],
      ];
  if (f.aliveTokensShare !== undefined) {
    rows.push(['Tokens born here, alive today', `${Math.round(f.aliveTokensShare * 100)}%`]);
  }

  return (
    <div className="origins-scrim" role="presentation" onClick={onClose}>
      <aside
        className="origins-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Field notes — ${era.earthEra}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="origins-drawer-head">
          <div>
            <p className="origins-kicker">Field notes</p>
            <h2>{era.earthEra}</h2>
            <p className="origins-sub">
              {ERA_CRYPTO_META[era.id].marketName} · {era.regime}
            </p>
            <p className="origins-sub">
              {fmtDateStr(era.startDate)} – {fmtDateStr(era.endDate)}
            </p>
          </div>
          <button className="origins-icon-btn" onClick={onClose} aria-label="Close field notes">
            <CloseIcon />
          </button>
        </div>

        <div className="origins-hero-stat">
          <span className="origins-hero-stat-value">{f.heroStat.value}</span>
          <span className="origins-hero-stat-label">{f.heroStat.label}</span>
        </div>

        <p className="origins-rule">{era.triggerReason}</p>

        <dl className="origins-stats">
          {rows.map(([k, v]) => (
            <div className="origins-stat" key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <div className="field-notes-share" role="group" aria-label="Share these field notes">
          <button
            type="button"
            className="origins-pill origins-pill-sm"
            onClick={() => save.run(() => exportEraFieldNotesPng(era, world))}
            disabled={save.state === 'busy'}
          >
            {saveLabel(save.state)}
          </button>
          <button
            type="button"
            className="origins-pill origins-pill-sm"
            onClick={() => copy('embed', embedSnippet(`/embed/era/${era.id}`, `${era.earthEra} · Origins field notes`, 420))}
          >
            {copied === 'embed' ? 'Copied!' : failed === 'embed' ? 'Copy blocked' : 'Copy embed'}
          </button>
        </div>

        <p className="origins-attribution"><Attribution variant="footer" /></p>
      </aside>
    </div>
  );
}
