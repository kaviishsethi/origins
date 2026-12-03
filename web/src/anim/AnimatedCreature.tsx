// AnimatedCreature — places one creature master verbatim (via <ArtSprite>) and gives it a species idle
// loop, a tap reaction and a grounded-only cast shadow. The file is never redrawn (docs/CHARACTER.md §7).

import { useCallback, useId, useRef, type KeyboardEvent, type ReactElement } from 'react';

import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import { INK } from '../world/palettes.ts';
import { playTap } from './soundEngine.ts';
import './anim.css';

export type DepthPlane = 'ground' | 'mid' | 'far';

export interface AnimatedCreatureProps {
  name: CreatureKey;
  /** World position of the asset's origin (feet, or body centre for swimmers and fliers). */
  x?: number;
  y?: number;
  scale?: number;
  flipX?: boolean;
  rotate?: number;
  /** Mid and far planes recede into the haze (group opacity) and idle a little slower. */
  depthPlane?: DepthPlane;
  /** Stable per-instance seed (e.g. the coin id) so no two creatures idle in lockstep. */
  phaseSeed?: string | number;
  /** Accessible name for the tap target. */
  label?: string;
  /** Called on tap / Enter / Space, after the hop starts. Makes the creature focusable. */
  onInspect?: () => void;
  reducedMotion?: boolean;
  className?: string;
}

/** Cast-shadow half-width per species, measured on each file; null = swimmer/flier, never a ground shadow. */
const SHADOW_RX: Record<CreatureKey, number | null> = {
  jellyfish: null,
  'ancient-one': null,
  mayfly: null,
  shrew: 32,
  trilobite: 28,
  grazer: 90,
  shellback: 44,
  'hatchling-hunter': 42,
  survivor: 40,
  'fire-starter': 50,
  'fossil-collector': 54,
};

const IDLE_CLASS: Record<CreatureKey, string> = {
  jellyfish: 'ac-idle--jellyfish',
  grazer: 'ac-idle--grazer',
  trilobite: 'ac-idle--trilobite',
  shrew: 'ac-idle--shrew',
  mayfly: 'ac-idle--mayfly',
  'ancient-one': 'ac-idle--ancient-one',
  'fire-starter': 'ac-idle--perk',
  'hatchling-hunter': 'ac-idle--perk',
  survivor: 'ac-idle--perk',
  shellback: 'ac-idle--perk',
  'fossil-collector': 'ac-idle--perk',
};

const BASE_DURATION: Record<string, number> = {
  'ac-idle--jellyfish': 3.6,
  'ac-idle--grazer': 5.6,
  'ac-idle--trilobite': 2.4,
  'ac-idle--shrew': 3.4,
  'ac-idle--mayfly': 1.4,
  'ac-idle--ancient-one': 7,
  'ac-idle--perk': 3.2,
};

const DEPTH: Record<DepthPlane, { opacity: number; slow: number }> = {
  ground: { opacity: 1, slow: 1 },
  mid: { opacity: 0.8, slow: 1.15 },
  far: { opacity: 0.58, slow: 1.35 },
};

const SHADOW_OPACITY = 0.22;
/** Hit-target padding around the art, in the asset's own units. */
const HIT_PAD = 10;

/** FNV-1a → [0, 1). */
function hash01(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

export function AnimatedCreature({
  name,
  x = 0,
  y = 0,
  scale = 1,
  flipX = false,
  rotate = 0,
  depthPlane = 'ground',
  phaseSeed,
  label,
  onInspect,
  reducedMotion = false,
  className,
}: AnimatedCreatureProps): ReactElement {
  const autoId = useId();
  const hopRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);

  const rx = SHADOW_RX[name];
  const [vbX, vbY, vbW, height] = ART[name].viewBox.split(/\s+/).map(Number);
  const depth = DEPTH[depthPlane];
  const idleClass = IDLE_CLASS[name];
  const r = hash01(String(phaseSeed ?? autoId) + name);
  const duration = BASE_DURATION[idleClass] * depth.slow * (0.92 + 0.16 * r);

  const inspect = useCallback(() => {
    playTap();
    if (!reducedMotion) {
      const hop = -Math.min(30, height * (rx === null ? 0.1 : 0.16));
      const ease = 'cubic-bezier(.3,.7,.4,1)';
      hopRef.current?.animate(
        [
          { transform: 'translate(0px, 0px) scale(1, 1)', easing: ease },
          { transform: 'translate(0px, 0px) scale(1.12, 0.84)', offset: 0.18, easing: ease },
          { transform: `translate(0px, ${hop}px) scale(0.92, 1.1)`, offset: 0.48, easing: 'ease-in' },
          { transform: 'translate(0px, 0px) scale(1.1, 0.88)', offset: 0.76, easing: ease },
          { transform: 'translate(0px, 0px) scale(0.98, 1.03)', offset: 0.88, easing: ease },
          { transform: 'translate(0px, 0px) scale(1, 1)' },
        ],
        { duration: 520 },
      );
      shadowRef.current?.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.08)', offset: 0.18 },
          { transform: 'scale(0.7)', offset: 0.48 },
          { transform: 'scale(1.1)', offset: 0.76 },
          { transform: 'scale(1)' },
        ],
        { duration: 520 },
      );
    }
    onInspect?.();
  }, [height, rx, reducedMotion, onInspect]);

  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inspect();
    }
  };

  const sx = scale * (flipX ? -1 : 1);
  const interactive = onInspect !== undefined;

  return (
    <g
      className={className}
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${sx} ${scale})`}
      opacity={depth.opacity === 1 ? undefined : depth.opacity}
      data-creature={name}
      onClick={inspect}
      onKeyDown={interactive ? onKeyDown : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? (label ?? name) : undefined}
      style={interactive ? { cursor: 'pointer' } : undefined}
    >
      {interactive && (
        // A generous invisible hit target over the whole art, so a tap between a jellyfish's tentacles
        // or on a thin tail always lands. Painted (opacity 0), so it hit-tests in every browser.
        <rect
          x={vbX - HIT_PAD}
          y={vbY - HIT_PAD}
          width={vbW + 2 * HIT_PAD}
          height={height + 2 * HIT_PAD}
          rx={HIT_PAD}
          fill={INK}
          fillOpacity={0}
          pointerEvents="all"
        />
      )}
      {rx !== null && (
        <ellipse
          ref={shadowRef}
          cx={0}
          cy={1}
          rx={rx}
          ry={Math.max(2, rx * 0.12)}
          fill={INK}
          opacity={SHADOW_OPACITY}
          style={{ transformOrigin: '0 0' }}
        />
      )}
      <g ref={hopRef} style={{ transformOrigin: '0 0' }}>
        <g
          className={reducedMotion ? undefined : `ac-idle ${idleClass}`}
          style={reducedMotion ? undefined : { animationDuration: `${duration.toFixed(2)}s`, animationDelay: `${(-r * duration).toFixed(2)}s` }}
        >
          <ArtSprite name={name} shadow={false} />
        </g>
      </g>
    </g>
  );
}
