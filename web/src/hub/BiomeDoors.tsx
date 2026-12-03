// The Data Biome threshold: entering the Biome from the Universe stops at two arched stone portals,
// one per world, instead of diving straight in. Each portal's double doors stand a sliver ajar; hover
// or focus swings them half open onto the world inside, and a click swings them wide (260 ms) before
// handing App the portal's centre for the usual camera dive. Escape, "← All Worlds" or a click on the
// sky closes it. Direct links (/lab, /lab?biome=dex) never pass through here.

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { sound } from '../anim/index.ts';

export type DoorId = 'rwa' | 'dex';

export interface DoorDive {
  search: string;
  tint: string;
}

interface Door {
  id: DoorId;
  title: string;
  sub: string;
  dive: DoorDive;
}

const DOORS: Door[] = [
  { id: 'rwa', title: 'RWAs vs. Wall Street', sub: 'Tokenized stocks, gold & Wall Street’s off-hours', dive: { search: '', tint: '#14296a' } },
  { id: 'dex', title: 'Token Launchpads & DEXs', sub: 'Pump.fun fees, venue share & Day-30 survival', dive: { search: '?biome=dex', tint: '#3b1630' } },
];

/** How long the leaves swing wide before the camera dives. */
const SWING_MS = 260;
/** The threshold's fade out on dismiss. */
const CLOSE_MS = 180;

export function BiomeDoors({
  stats,
  reducedMotion,
  onDive,
  onClose,
}: {
  /** Live figures per door; each stays on one line. */
  stats: Record<DoorId, string[]>;
  reducedMotion: boolean;
  onDive: (origin: { x: number; y: number }, dive: DoorDive) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState<DoorId | null>(null);
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = () => {
    if (opening || closing) return;
    if (reducedMotion) return onClose();
    setClosing(true);
    timer.current = window.setTimeout(onClose, CLOSE_MS);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // Focus lands on the first door; Tab cycles inside; Escape closes.
  useEffect(() => {
    root.current?.querySelector<HTMLButtonElement>('.bd-door')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !root.current) return;
      const items = [...root.current.querySelectorAll<HTMLButtonElement>('button')];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === items.length - 1 ? 0 : i + 1;
      e.preventDefault();
      items[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dive = (door: Door, el: HTMLElement) => {
    if (opening || closing) return;
    const box = (el.querySelector('.bd-opening') ?? el).getBoundingClientRect();
    const origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    if (reducedMotion) return onDive(origin, door.dive);
    sound.playTap();
    setOpening(door.id);
    timer.current = window.setTimeout(() => onDive(origin, door.dive), SWING_MS);
  };

  // Only a click on the open sky (not a door or the pill) closes.
  const onBackdrop = (e: ReactMouseEvent) => {
    if (!(e.target as HTMLElement).closest('button')) close();
  };

  return (
    <div
      ref={root}
      className={`bd${closing ? ' is-closing' : ''}${opening ? ' is-diving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bd-title"
      onClick={onBackdrop}
    >
      <div className="origins-switch bd-back">
        <button type="button" className="origins-worlds-back" onClick={close}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" />
          </svg>
          All Worlds
        </button>
      </div>

      <header className="bd-head">
        <h2 id="bd-title" className="bd-title">Two doors into the Data Biome</h2>
        <p className="bd-sub">Pick a world to dive into.</p>
      </header>

      <div className="bd-doors">
        {DOORS.map((door) => (
          <button
            key={door.id}
            type="button"
            className={`bd-door is-${door.id}${opening === door.id ? ' is-open' : ''}`}
            onClick={(e) => dive(door, e.currentTarget)}
          >
            <span className="bd-portal" aria-hidden>
              <i className="bd-spill" />
              <span className="bd-opening">
                {door.id === 'rwa' ? <RwaWorld /> : <DexWorld />}
                <span className="bd-leaf is-l">
                  <Leaf id={door.id} side="l" />
                </span>
                <span className="bd-leaf is-r">
                  <Leaf id={door.id} side="r" />
                </span>
              </span>
              <Frame id={door.id} />
            </span>
            <span className="bd-caption">
              <strong className="bd-name">{door.title}</strong>
              <span className="bd-desc">{door.sub}</span>
              <span className="bd-stat">
                {stats[door.id].map((part, i) => (
                  <span key={i}>
                    {i > 0 && ' · '}
                    <span className="bd-stat-part">{part}</span>
                  </span>
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// --- The portal -------------------------------------------------------------------------------
// Drawn on a 240×330 grid. The opening is x 30–210, its arch centred at (120, 122) with r 90, down to
// the sill at y 300; CSS sizes .bd-opening to exactly that box.

const STONE: Record<DoorId, { outer: string; band: string; bevel: string; rim: string; joint: string; base: string; step: string }> = {
  rwa: { outer: '#1a2560', band: '#2a3f8f', bevel: '#4a63b8', rim: '#8fb4ff', joint: '#15204f', base: '#22336f', step: '#162253' },
  dex: { outer: '#341a30', band: '#5a2a3f', bevel: '#8a4a36', rim: '#f2a07a', joint: '#2a1426', base: '#4a2236', step: '#2e1528' },
};

const OUTER = 'M8,300 V120 A112,112 0 0 1 232,120 V300 Z';
const BAND = 'M20,300 V121 A100,100 0 0 1 220,121 V300 Z';
const INNER = 'M30,300 V122 A90,90 0 0 1 210,122 V300 Z';

function Frame({ id }: { id: DoorId }) {
  const c = STONE[id];
  // Voussoir joints fan out across the arch band.
  const joints = [-72, -54, -36, -18, 18, 36, 54, 72].map((deg) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return { x1: 120 + Math.cos(a) * 90, y1: 122 + Math.sin(a) * 90, x2: 120 + Math.cos(a) * 112, y2: 120 + Math.sin(a) * 112 };
  });
  return (
    <svg className="bd-frame" viewBox="0 0 240 330" preserveAspectRatio="xMidYMid meet">
      <path d={`${OUTER} ${INNER}`} fillRule="evenodd" fill={c.outer} />
      <path d={`${BAND} ${INNER}`} fillRule="evenodd" fill={c.band} />
      {/* Bevel: a lit inner lip on the left, the same lip in shadow on the right. */}
      <path d="M24,300 V122 A96,96 0 0 1 120,26 V32 A90,90 0 0 0 30,122 V300 Z" fill={c.bevel} />
      <path d="M8,300 V120 A112,112 0 0 1 120,8" fill="none" stroke={c.rim} strokeOpacity=".55" strokeWidth="2" />
      {joints.map((j, i) => (
        <line key={i} x1={j.x1} y1={j.y1} x2={j.x2} y2={j.y2} stroke={c.joint} strokeWidth="2.4" />
      ))}
      {[176, 236].map((y) => (
        <g key={y}>
          <line x1="8" x2="30" y1={y} y2={y} stroke={c.joint} strokeWidth="2.4" />
          <line x1="210" x2="232" y1={y} y2={y} stroke={c.joint} strokeWidth="2.4" />
        </g>
      ))}
      {/* Gold keystone. */}
      <path d="M106,4 H134 L130,40 H110 Z" fill="#f4b942" />
      <path d="M120,4 H134 L130,40 H120 Z" fill="#d99a2b" />
      <path d="M115,15 L120,10 L125,15 L120,20 Z" fill="#fff1c4" />
      {/* Sill, plinth and step. */}
      <rect x="22" y="296" width="196" height="8" rx="2" fill={c.bevel} />
      <rect x="4" y="302" width="232" height="14" rx="3" fill={c.base} />
      <rect x="4" y="302" width="232" height="3" rx="1.5" fill={c.rim} opacity=".35" />
      <rect x="0" y="316" width="240" height="14" rx="3" fill={c.step} />
    </svg>
  );
}

/** One door leaf (90×268 half of the opening, arched top), flat-vector with inset panels and studs. */
function Leaf({ id, side }: { id: DoorId; side: 'l' | 'r' }) {
  const c =
    id === 'rwa'
      ? { face: '#2d4aa0', panel: '#24408f', lit: '#4a6fd0', edge: '#1a2c6e', motif: '#6ea8fe' }
      : { face: '#7a3a32', panel: '#66302c', lit: '#a85c40', edge: '#4a1f24', motif: '#f07167' };
  // Drawn as the left leaf; the right one is its mirror.
  return (
    <svg viewBox="0 0 90 268" preserveAspectRatio="none" className="bd-leaf-svg">
      <g transform={side === 'r' ? 'translate(90 0) scale(-1 1)' : undefined}>
        <path d="M0,268 V90 A90,90 0 0 1 90,0 V268 Z" fill={c.face} />
        {/* Hinge-side highlight and the dark meeting edge. */}
        <path d="M0,268 V90 A90,90 0 0 1 6,57.7 V268 Z" fill={c.lit} />
        <rect x="84" y="0" width="6" height="268" fill={c.edge} />
        {/* Upper arched panel with a diamond motif, lower square panel. */}
        <path d="M14,150 V92 A76,76 0 0 1 76,17.3 V150 Z" fill={c.panel} />
        <path d="M45,66 L60,90 L45,114 L30,90 Z" fill="none" stroke={c.motif} strokeWidth="2.4" strokeOpacity=".7" />
        <rect x="14" y="164" width="62" height="88" rx="3" fill={c.panel} />
        <path d="M14,164 H76 V168 H18 V252 H14 Z" fill={c.edge} opacity=".5" />
        <path d="M26,208 H64" stroke={c.motif} strokeWidth="2.4" strokeOpacity=".5" strokeLinecap="round" />
        {/* Gold studs and ring pull near the meeting edge. */}
        {[72, 240].map((y) => (
          <circle key={y} cx="7" cy={y} r="2.4" fill="#f4b942" />
        ))}
        <circle cx="76" cy="158" r="6" fill="none" stroke="#f4b942" strokeWidth="2.6" />
        <circle cx="76" cy="151" r="2.6" fill="#d99a2b" />
      </g>
    </svg>
  );
}

// --- The worlds inside (180×268 to match the opening; y 0 is 90 below the arch crown) ------------------------------------------

/** Motes drifting up through the doorway; the CSS `--d` delay staggers them. */
function Motes({ points, colors }: { points: Array<[number, number, number]>; colors: [string, string] }) {
  return (
    <g>
      {points.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={colors[i % 2]} className="bd-mote" style={{ animationDelay: `${(-i * 0.73).toFixed(2)}s` }} />
      ))}
    </g>
  );
}

function RwaWorld() {
  const towers: Array<[number, number, number]> = [
    [18, 70, 20],
    [42, 104, 22],
    [70, 82, 18],
    [94, 124, 24],
    [124, 92, 20],
    [148, 112, 22],
  ];
  const ground = 150;
  return (
    <svg className="bd-world" viewBox="0 -90 180 268" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bd-rwa-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1c55" />
          <stop offset=".55" stopColor="#1d4f7a" />
          <stop offset="1" stopColor="#3a8f8a" />
        </linearGradient>
        <radialGradient id="bd-rwa-corona">
          <stop offset=".55" stopColor="#f4b942" stopOpacity=".55" />
          <stop offset="1" stopColor="#f4b942" stopOpacity="0" />
        </radialGradient>
        <mask id="bd-rwa-crescent">
          <circle cx="118" cy="0" r="17" fill="#fff" />
          <circle cx="125" cy="-5" r="15" fill="#000" />
        </mask>
      </defs>
      <rect y="-90" width="180" height="268" fill="url(#bd-rwa-sky)" />
      {[
        [40, -40],
        [62, 2],
        [84, -60],
        [150, 52],
        [30, 34],
        [158, -24],
        [100, 30],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.1" fill="#f4f1ea" opacity=".7" />
      ))}
      {/* The eclipse: a gold corona round a crescent sliver. */}
      <g className="bd-sun">
        <circle cx="118" cy="0" r="30" fill="url(#bd-rwa-corona)" />
        <circle cx="118" cy="0" r="17" fill="#15306a" />
        <circle cx="118" cy="0" r="17" fill="#fff1c4" mask="url(#bd-rwa-crescent)" />
      </g>
      {/* Far skyline in haze. */}
      <path d="M0,150 V118 H14 V100 H30 V112 H46 V92 H60 V106 H80 V86 H96 V110 H116 V96 H134 V108 H152 V90 H168 V104 H180 V150 Z" fill="#1b3a70" opacity=".8" />
      {towers.map(([x, h, w], i) => (
        <g key={i}>
          <rect x={x} y={ground - h} width={w} height={h} fill={i % 2 ? '#1f4fa0' : '#2a64b8'} />
          <rect x={x + w * 0.62} y={ground - h} width={w * 0.38} height={h} fill="#173f86" opacity=".75" />
          <rect x={x + w * 0.14} y={ground - h + 5} width={w * 0.14} height={h - 10} rx="1.5" fill="#6ea8fe" opacity=".35" />
          {Array.from({ length: Math.floor((h - 12) / 14) }, (_, j) => (
            <rect key={j} x={x + w * 0.36} y={ground - h + 10 + j * 14} width={w * 0.18} height="4" fill="#ffd98a" opacity=".75" className="bd-window" style={{ animationDelay: `${((i * 3 + j) * 0.37).toFixed(2)}s` }} />
          ))}
          <rect x={x + w / 2 - 1} y={ground - h - 8} width="2" height="8" fill="#173f86" />
          <circle cx={x + w / 2} cy={ground - h - 9} r="2" fill={i % 2 ? '#4fd1a5' : '#f4b942'} className="bd-beacon" />
        </g>
      ))}
      {/* Harbour water with the towers' light on it. */}
      <rect y={ground} width="180" height="28" fill="#0d1f4a" />
      {[160, 166, 172].map((y, i) => (
        <path key={y} d={`M${20 + i * 14},${y} H${80 + i * 10} M${104 - i * 6},${y} H${160 - i * 8}`} stroke="#4fd1a5" strokeOpacity={0.35 - i * 0.08} strokeWidth="2" strokeLinecap="round" />
      ))}
      <Motes
        points={[
          [26, 150, 1.6],
          [58, 160, 1.3],
          [88, 154, 1.8],
          [112, 166, 1.4],
          [140, 152, 1.6],
          [164, 162, 1.3],
          [40, 170, 1.2],
        ]}
        colors={['#f4b942', '#4fd1a5']}
      />
    </svg>
  );
}

function DexWorld() {
  return (
    <svg className="bd-world" viewBox="0 -90 180 268" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bd-dex-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a0f2a" />
          <stop offset=".6" stopColor="#5a1f3a" />
          <stop offset="1" stopColor="#b4523a" />
        </linearGradient>
        <radialGradient id="bd-dex-moon">
          <stop offset=".5" stopColor="#f4b942" stopOpacity=".5" />
          <stop offset="1" stopColor="#f4b942" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bd-dex-crater">
          <stop offset="0" stopColor="#ffd98a" />
          <stop offset=".5" stopColor="#f4b942" stopOpacity=".8" />
          <stop offset="1" stopColor="#f07167" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect y="-90" width="180" height="268" fill="url(#bd-dex-sky)" />
      {/* The amber moon. */}
      <g className="bd-sun">
        <circle cx="60" cy="2" r="34" fill="url(#bd-dex-moon)" />
        <circle cx="60" cy="2" r="18" fill="#f4b942" />
        <circle cx="55" cy="-3" r="11" fill="#f8cf6a" opacity=".6" />
        <circle cx="66" cy="8" r="3.2" fill="#d99a2b" />
        <circle cx="52" cy="10" r="2" fill="#d99a2b" />
      </g>
      {/* Back ridges, then the caldera with its glowing crater and lava runs. */}
      <path d="M0,124 L22,104 L40,114 L62,96 L84,112 L106,100 L132,116 L156,98 L180,110 V178 H0 Z" fill="#4a1f38" />
      <ellipse cx="112" cy="84" rx="30" ry="12" fill="url(#bd-dex-crater)" className="bd-crater" />
      <path d="M40,178 L92,88 H132 L180,160 V178 Z" fill="#2a1226" />
      <path d="M112,88 H132 L180,160 V178 H150 Z" fill="#3b1830" />
      <ellipse cx="112" cy="88" rx="20" ry="4" fill="#f4b942" />
      <path d="M104,90 L98,108 L104,122 L96,142" fill="none" stroke="#f07167" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M122,90 L128,104 L124,116" fill="none" stroke="#f4b942" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
      {/* Foreground basalt. */}
      <path d="M0,150 L18,140 L34,148 L50,138 L60,178 H0 Z" fill="#1c0b1a" />
      <path d="M140,178 L156,150 L170,158 L180,148 V178 Z" fill="#1c0b1a" />
      <Motes
        points={[
          [106, 88, 1.8],
          [114, 86, 1.4],
          [120, 90, 1.6],
          [100, 92, 1.3],
          [126, 88, 1.8],
          [110, 92, 1.2],
          [118, 84, 1.5],
        ]}
        colors={['#f07167', '#f4b942']}
      />
    </svg>
  );
}
