// Origins SurvivalStudyModal — the original finding (GLOSSARY.md "Survival study").
//
// One launch cohort of Solana pools followed from day 1 to today. Bars sit on an absolute 0–100%
// scale with their 95% margin of error, and the sample size, method and the (estimated) launch rate
// are shown so the number is never overclaimed.

import { useEffect } from 'react';
import type { SurvivalStudy } from '../../../shared/types.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { Attribution } from '../components/Attribution.tsx';

export interface SurvivalStudyModalProps {
  study: SurvivalStudy | null;
  open: boolean;
  onClose: () => void;
}

const clampPct = (v: number) => Math.max(0, Math.min(100, v));

export function SurvivalStudyModal({ study, open, onClose }: SurvivalStudyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!study || !open) return null;

  return (
    <div className="origins-scrim origins-scrim-center" role="presentation" onClick={onClose}>
      <div
        className="origins-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Survival study"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="origins-drawer-head">
          <div>
            <p className="origins-kicker">Survival study</p>
            <h2>How long do new tokens live?</h2>
            <p className="origins-sub">
              n = {study.sampleSize} pools launched {fmtDateStr(study.cohortLaunchedFrom)} –{' '}
              {fmtDateStr(study.cohortLaunchedTo)}
            </p>
          </div>
          <button className="origins-icon-btn" onClick={onClose} aria-label="Close survival study">
            ✕
          </button>
        </div>

        <p className="origins-lede">{study.headlineFinding}</p>

        <div className="origins-cohorts">
          {study.cohorts.map((c) => {
            const rate = clampPct(c.survivalRatePct);
            const lo = clampPct(c.survivalRatePct - c.marginOfErrorPct);
            const hi = clampPct(c.survivalRatePct + c.marginOfErrorPct);
            return (
              <div className="origins-cohort" key={c.label}>
                <div className="origins-cohort-top">
                  <span className="origins-cohort-age">{c.ageLabel}</span>
                  <span className="origins-cohort-rate">
                    {rate.toFixed(0)}% <span className="origins-cohort-moe">± {c.marginOfErrorPct.toFixed(0)}</span>
                  </span>
                </div>
                <div
                  className="origins-bar"
                  role="img"
                  aria-label={`${c.ageLabel}: ${rate.toFixed(0)}% still trading, plus or minus ${c.marginOfErrorPct.toFixed(0)} points`}
                >
                  <div className="origins-bar-fill" style={{ width: `${rate}%` }} />
                  <div className="origins-bar-moe" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
                </div>
                <p className="origins-cohort-meta">
                  {c.alivePools} of {c.sampledPools} pools · {c.label}
                </p>
              </div>
            );
          })}
          <div className="origins-bar-axis" aria-hidden>
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>

        <p className="origins-sub">{study.method}</p>
        <p className="origins-sub">
          Launch rate: {study.newPoolsRateLabel} — an estimate, not a count. Alive needs{' '}
          {fmtCompactUsd(study.liquidityThresholdUsd)}+ liquidity and {fmtCompactUsd(study.activeVolumeThresholdUsd)}+ daily
          volume. Bars show the 95% margin of error.
        </p>
        <p className="origins-attribution"><Attribution variant="footer" /></p>
      </div>
    </div>
  );
}
