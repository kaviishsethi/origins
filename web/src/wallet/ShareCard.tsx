// Origins ShareCard — Phase 3.
//
// The luminous stop-11 card: dark indigo, Solana gradient edge, the wallet's mini-ground header,
// the living persona creature (idling via AnimatedCreature), four honest stats and exactly three
// working actions: Share on X, Save image, Copy link.

import { useEffect, useMemo, useState } from 'react';
import { PERSONAS } from '../../../shared/personas.ts';
import type { WalletLife, WorldData } from '../../../shared/types.ts';
import { AnimatedCreature } from '../anim/index.ts';
import { ArtSprite } from '../art/registry.ts';
import { useViewport } from '../hooks/useViewport.ts';
import { buildPriceSampler, computeLogBounds, fmtDateStr } from '../world/terrain.ts';
import { downloadShareCard, prefetchShareFont } from './exportCard.ts';
import { formatBestTradeBig } from './stops.ts';
import { Attribution, COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';

export interface ShareCardProps {
  life: WalletLife;
  world: WorldData;
  compact?: boolean;
}

function personaScale(id: string): number {
  if (id === 'grazer') return 0.68;
  if (id === 'mayfly') return 1.12;
  if (id === 'shellback') return 1.38;
  if (id === 'ancient-one') return 1.24;
  return 1.16;
}

function shareLineFor(life: WalletLife): string {
  return PERSONAS.find((persona) => persona.id === life.persona.primary.id)?.shareLine ?? 'This is my Solana life.';
}

function MiniGround({ world, hatchDate }: { world: WorldData; hatchDate: string }) {
  const paths = useMemo(() => {
    const daily = world.daily;
    if (daily.length === 0) return null;
    const firstTs = daily[0].ts;
    const lastTs = daily[daily.length - 1].ts;
    const hatchTs = Date.parse(`${hatchDate}T00:00:00Z`);
    const { lo, hi } = computeLogBounds(daily);
    const priceAt = buildPriceSampler(daily);
    const W = 936;
    const H = 300;
    // Generous headroom so the SOL peak never touches the Origins mark or the address.
    const top = 62;
    const bottom = H - 24;
    const X = (ts: number) => ((ts - firstTs) / Math.max(1, lastTs - firstTs)) * W;
    const Y = (price: number) => bottom - ((Math.log(Math.max(1e-6, price)) - lo) / (hi - lo)) * (bottom - top);
    const N = 120;
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= N; i++) {
      const ts = firstTs + ((lastTs - firstTs) * i) / N;
      pts.push([X(ts), Y(priceAt(ts)), ts]);
    }
    const ridge = (dy: number) =>
      `M${pts.map(([x, y]) => `${x.toFixed(1)},${(y + dy).toFixed(1)}`).join(' L')} L${W},${H} L0,${H}Z`;
    const line = (points: Array<[number, number, number]>) =>
      points.length ? `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}` : '';
    return {
      strata: [ridge(0), ridge(9), ridge(25)],
      line: line(pts),
      trail: line(pts.filter(([, , ts]) => ts >= hatchTs)),
    };
  }, [world, hatchDate]);

  if (!paths) return null;
  return (
    <svg className="share-card-ground" viewBox="0 0 936 300" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="share-mini-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1050" />
          <stop offset=".58" stopColor="#2b5fd0" />
          <stop offset="1" stopColor="#5a6ab0" />
        </linearGradient>
      </defs>
      <rect width="936" height="300" fill="url(#share-mini-sky)" />
      <circle cx="760" cy="96" r="118" fill="#fff" opacity=".12" />
      <path d={paths.strata[0]} fill="#5a6ab0" />
      <path d={paths.strata[1]} fill="#4a5a9e" />
      <path d={paths.strata[2]} fill="#263468" />
      <path d={paths.line} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" />
      {paths.trail && (
        <>
          <path d={paths.trail} fill="none" stroke="#15122a" strokeOpacity=".42" strokeWidth="9" strokeLinejoin="round" />
          <path d={paths.trail} fill="none" stroke="#c4f07a" strokeWidth="4" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

export function shareUrlFor(address: string): string {
  if (typeof window === 'undefined') return `?wallet=${address}`;
  return `${window.location.origin}${window.location.pathname}?wallet=${encodeURIComponent(address)}`;
}

export function ShareCard({ life, world, compact = false }: ShareCardProps) {
  const { reducedMotion } = useViewport();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const shareLine = shareLineFor(life);
  const personaId = life.persona.primary.id;
  const floating = personaId === 'ancient-one' || personaId === 'mayfly';
  const best = formatBestTradeBig(life.bestTrade);
  const link = shareUrlFor(life.address);

  // Warm the embedded Outfit font so "Save image" is instant and always in the real typeface.
  useEffect(() => prefetchShareFont(), []);

  const shareOnX = () => {
    const text = [
      `I'm a ${life.persona.primary.name} on Solana. “${shareLine}”`,
      [`${life.graveyard.totalBuried} fossils`, life.bestTrade ? `best trade ${best}` : '', `${life.erasSurvived.length} eras.`]
        .filter(Boolean)
        .join(' · '),
      `Walk your wallet’s life on Origins. ${COINGECKO_ATTRIBUTION_TEXT}`,
    ].join('\n');
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const saveImage = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await downloadShareCard(life, world, shareLine);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save the image.');
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const input = document.createElement('textarea');
        input.value = link;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className={`share-card${compact ? ' share-card-compact' : ''}`} aria-label={`${life.persona.primary.name} share card`}>
      <div className="share-card-head">
        <MiniGround world={world} hatchDate={life.hatchDate} />
        <div className="share-card-brandline">
          <svg viewBox="31 -54 53 35" aria-hidden="true">
            <ArtSprite name="mark" />
          </svg>
          <span>Origins</span>
          <span className="share-card-address">{life.address.slice(0, 4)}…{life.address.slice(-4)}</span>
        </div>
      </div>

      <div className="share-card-creature" aria-hidden="true">
        <svg viewBox="-210 -178 420 220">
          <AnimatedCreature
            name={personaId}
            x={personaId === 'mayfly' ? 62 : 0}
            y={floating ? -58 : 2}
            scale={personaScale(personaId)}
            phaseSeed={life.address}
            reducedMotion={reducedMotion}
          />
        </svg>
      </div>

      <h2>{life.persona.primary.name}</h2>
      <p className="share-card-line">{shareLine}</p>

      <dl className="share-card-stats">
        <div>
          <dt>Hatched</dt>
          <dd>{life.hatchDate.slice(0, 4)}</dd>
        </div>
        <div>
          <dt>Eras</dt>
          <dd>{life.erasSurvived.length}</dd>
        </div>
        <div>
          <dt>Fossils</dt>
          <dd>{life.graveyard.totalBuried}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{best}</dd>
        </div>
      </dl>

      <p className="share-card-date">{fmtDateStr(life.hatchDate)} to today · <Attribution variant="footer" /></p>

      <div className="share-card-actions">
        <button type="button" className="share-action share-action-x" onClick={shareOnX}>
          Share on X
        </button>
        <button type="button" className="share-action share-action-save" onClick={saveImage} disabled={saving}>
          {saving ? 'Saving…' : 'Save image'}
        </button>
        <button type="button" className="share-action share-action-copy" onClick={copyLink}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </div>
      {saveError && <p className="share-card-error" role="alert">{saveError}</p>}
    </article>
  );
}
