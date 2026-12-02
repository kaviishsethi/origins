// Origins IntroSequence — a 10-second Kurzgesagt opener (docs audit §5 P2).
//
// One continuous shot on a CSS timeline: a starry cosmos → the camera pushes into the glowing
// Hadean lava sea while a day counter ticks up to Solana's real age (from world.daily, no fixed
// dates) → "SOLANA · A NATURAL HISTORY" with the two ways in → a scan-line wipe straight into
// chapter 1. "Start walking", "Extinction Lab" and "Walk your wallet" are there from the first frame. Only a click,
// Enter or Escape leaves; a stray scroll wheel never skips it. Reduced motion lands on the title.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ParticleCanvas } from '../anim/index.ts';
import { PALETTES } from '../world/palettes.ts';
import { WorldScene } from '../world/WorldScene.tsx';
import { DAY_MS, dayNumber, fmtDate, fmtDateStr } from '../world/terrain.ts';
import type { DailyPoint, WorldData } from '../../../shared/types.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';

export interface IntroSequenceProps {
  world: WorldData;
  desktop: boolean;
  reducedMotion: boolean;
  onEnter: () => void;
  onWallet: () => void;
  onLab: () => void;
}

/** Counter runs over this window of the 10s timeline (matches origins.css `intro-*` keyframes). */
const COUNT_FROM_S = 4.1;
const COUNT_TO_S = 7.0;
const WIPE_MS = 720;
/** Dates never break across lines on a phone ("2 Dec" / "2026"). */
const nb = (s: string) => s.replace(/ /g, '\u00A0');

export function IntroSequence({ world, desktop, reducedMotion, onEnter, onWallet, onLab }: IntroSequenceProps) {
  const [leaving, setLeaving] = useState(false);
  const dayRef = useRef<HTMLSpanElement>(null);
  const dateRef = useRef<HTMLSpanElement>(null);

  const genesisTs = Date.parse(`${world.genesisDate}T00:00:00Z`);
  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : genesisTs;
  const totalDays = dayNumber(latestTs, genesisTs);

  // The molten shot stays purely Hadean: a flat sea at the first price, with no later hills peeking in
  // from the right. Two far-off anchors keep the real log scale (all-time low/high), so the sea sits
  // exactly where chapter 1's ground does.
  const hadeanDaily = useMemo<DailyPoint[]>(() => {
    const d = world.daily;
    if (d.length === 0) return d;
    let lo = d[0];
    let hi = d[0];
    for (const p of d) {
      if (p.price > 0 && p.price < lo.price) lo = p;
      if (p.price > hi.price) hi = p;
    }
    const at = (p: DailyPoint, days: number): DailyPoint => ({ ...p, ts: genesisTs + days * DAY_MS });
    return [at(hi, -40000), at(lo, -36000), at(d[0], -30000), at(d[0], 30000)];
  }, [world.daily, genesisTs]);

  // The ticking day counter: eased count from day 1 to today, written straight to the DOM.
  useEffect(() => {
    const write = (day: number) => {
      if (dayRef.current) dayRef.current.textContent = day.toLocaleString('en-US');
      if (dateRef.current) dateRef.current.textContent = nb(fmtDate(genesisTs + (day - 1) * DAY_MS));
    };
    if (reducedMotion) {
      write(totalDays);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const k = Math.min(1, Math.max(0, (t - COUNT_FROM_S) / (COUNT_TO_S - COUNT_FROM_S)));
      const eased = 1 - (1 - k) ** 3;
      write(Math.max(1, Math.round(1 + eased * (totalDays - 1))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, totalDays, genesisTs]);

  const leave = useCallback(
    (then: () => void) => {
      if (leaving) return;
      if (reducedMotion) {
        then();
        return;
      }
      setLeaving(true);
      window.setTimeout(then, WIPE_MS);
    },
    [leaving, reducedMotion],
  );
  const begin = useCallback(() => leave(onEnter), [leave, onEnter]);
  const wallet = useCallback(() => leave(onWallet), [leave, onWallet]);
  const lab = useCallback(() => leave(onLab), [leave, onLab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        begin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [begin]);

  return (
    <div
      className={`origins-intro${leaving ? ' is-leaving' : ''}${reducedMotion ? ' is-still' : ''}`}
      role="dialog"
      aria-label="Solana, a natural history"
    >
      {/* Shot 2 (under): the Hadean lava sea, molten before the first price. */}
      <div className="intro-hadean" aria-hidden>
        <WorldScene
          daily={hadeanDaily}
          eras={world.eras}
          focusTs={genesisTs}
          spanDays={520}
          desktop={desktop}
          paletteOverride={PALETTES.hadean}
          geckoPose="none"
          showPriceRuler={false}
          stormIntensity={0}
          reducedMotion={reducedMotion}
          className="origins-world"
        />
      </div>

      {/* Shot 1 (over): the cosmos the camera falls out of. */}
      <div className="intro-cosmos" aria-hidden>
        <ParticleCanvas mode="stars" intensity={1} scrollVelocity={0} reducedMotion={reducedMotion} />
        <div className="intro-orb" />
      </div>

      <div className="intro-copy">
        <p className="intro-line intro-line-1">
          {nb(fmtDateStr(world.genesisDate))}{'\u00A0· '}Solana’s genesis
        </p>
        <p className="intro-line intro-line-2">Before the first price, the ground was molten.</p>

        <div className="intro-counter" aria-live="off">
          <span className="intro-counter-day">
            day <span ref={dayRef}>1</span>
          </span>
          <span className="intro-counter-date" ref={dateRef}>
            {nb(fmtDateStr(world.genesisDate))}
          </span>
        </div>

        <div className="intro-title">
          <img className="intro-mark" src={markUrl} alt="" width={84} height={56} />
          <h1>
            SOLANA <span className="intro-title-dot">·</span> A NATURAL HISTORY
          </h1>
          <p className="intro-title-sub">
            {totalDays.toLocaleString('en-US')} days. Every hill is real price; every chapter is cut from CoinGecko data.
          </p>
          <div className="intro-actions">
            <button className="origins-btn origins-btn-primary" onClick={begin}>
              Begin the walk
            </button>
            <button className="origins-btn origins-btn-ghost" onClick={lab}>
              Extinction Lab
            </button>
            <button className="origins-btn origins-btn-ghost" onClick={wallet}>
              Your wallet
            </button>
          </div>
          <p className="origins-attribution"><Attribution variant="footer" /></p>
        </div>
      </div>

      <div className="intro-skip">
        <button className="origins-pill origins-pill-sm" onClick={begin}>
          Start walking
        </button>
        <button className="origins-pill origins-pill-sm" onClick={lab}>
          Extinction Lab
        </button>
        <button className="origins-pill origins-pill-sm" onClick={wallet}>
          Walk your wallet
        </button>
      </div>

      <div className="intro-scan" aria-hidden />
    </div>
  );
}
