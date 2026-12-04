// Launch survival bars for /embed/extinction-lab: day 1/7/30/today estimates with Wilson 95% bands.

import type { DexSurvivalReport } from '../../../shared/types.ts';
import { checkpoint, pct0 } from './labData.ts';

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;

/** Four checkpoint estimates on an absolute 0–100% scale, with Wilson bounds when supplied. */
export function SurvivalBars({ d, tall = false }: { d: DexSurvivalReport; tall?: boolean }) {
  const VW = 260;
  const VH = tall ? 190 : 150;
  const top = 18;
  const bottom = VH - 26;
  const left = 30;
  const colW = 36;
  const gap = (VW - left - 4 * colW) / 4;
  const Y = (p: number) => bottom - (Math.max(0, Math.min(100, p)) / 100) * (bottom - top);
  return (
    <svg className="lab-bars" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`${d.name}: ${CHECKPOINTS.map((k) => `${k} ${pct0(checkpoint(d, k)?.survivalRatePct ?? NaN)}`).join(', ')}`}>
      {[0, 50, 100].map((t) => (
        <g key={t}>
          <line x1={left - 4} x2={VW} y1={Y(t)} y2={Y(t)} className="lab-bars-grid" />
          <text x={left - 8} y={Y(t)} dy="0.35em" textAnchor="end" className="lab-bars-axis">
            {t}
          </text>
        </g>
      ))}
      {CHECKPOINTS.map((k, i) => {
        const c = checkpoint(d, k);
        if (!c) return null;
        const x = left + gap / 2 + i * (colW + gap);
        const r = c.survivalRatePct;
        const lo = c.ciLowPct;
        const hi = c.ciHighPct;
        const labelY = Math.max(top - 4, Y(hi ?? r) - 6);
        return (
          <g key={k} className={k === 'Today' ? 'is-today' : k === 'Day 30' ? 'is-key' : undefined}>
            <rect x={x} y={Y(r)} width={colW} height={Math.max(1, bottom - Y(r))} rx={6} className="lab-bars-bar" />
            {lo != null && hi != null && <>
              <rect x={x - 3} y={Y(hi)} width={colW + 6} height={Math.max(1, Y(lo) - Y(hi))} rx={4} className="lab-bars-band" />
              <line x1={x + colW / 2} x2={x + colW / 2} y1={Y(hi)} y2={Y(lo)} className="lab-bars-whisker" />
            </>}
            <text x={x + colW / 2} y={labelY} textAnchor="middle" className="lab-bars-value">
              {pct0(r)}
            </text>
            <text x={x + colW / 2} y={VH - 8} textAnchor="middle" className="lab-bars-label">
              {k === 'Today' ? 'Today' : k.replace('Day ', 'D')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
