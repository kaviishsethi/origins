// Origins ShortcutOverlay — the "?" Field Guide to the keyboard.
//
// A frosted modal that lists every working shortcut across the three views. It owns the keyboard
// while open (Escape or "?" closes, Tab cycles inside it) and hands focus back to where it came from.
// Every key and icon is Outfit text or an inline SVG: Outfit has no arrow or close glyphs, and a
// system-font fallback forces a layout pass on first open.

import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const STROKE = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

/** A crisp 14px close X. */
export function CloseIcon() {
  return (
    <svg {...STROKE} width="14" height="14" viewBox="0 0 14 14" strokeWidth="1.8">
      <path d="M3 3l8 8M11 3l-8 8" />
    </svg>
  );
}

/** A crisp 13px arrow, pointing right by default. */
export function ArrowIcon({ dir = 'right', className }: { dir?: 'left' | 'right'; className?: string }) {
  return (
    <svg {...STROKE} width="13" height="13" viewBox="0 0 13 13" strokeWidth="1.8" className={className ? `origins-arrow ${className}` : 'origins-arrow'}>
      <path d={dir === 'right' ? 'M2 6.5h9M7.5 3l3.5 3.5L7.5 10' : 'M11 6.5H2M5.5 3L2 6.5 5.5 10'} />
    </svg>
  );
}

/** True when a key press belongs to a text field, not a page shortcut. */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

const Key = ({ children, label }: { children: ReactNode; label?: string }) => (
  <kbd className="shortcut-key" aria-label={label}>
    {children}
  </kbd>
);
const LeftRight = () => (
  <>
    <Key label="Left arrow">
      <ArrowIcon dir="left" />
    </Key>
    <Key label="Right arrow">
      <ArrowIcon />
    </Key>
  </>
);

type Row = [keys: ReactNode, action: string];
const GROUPS: Array<{ title: string; rows: Row[] }> = [
  {
    title: 'Solana’s life',
    rows: [
      [<LeftRight key="k" />, 'Step chapters'],
      [<Key key="k">Space</Key>, 'Play or pause the film'],
      [<Key key="k">F</Key>, 'Field notes'],
      [<Key key="k">R</Key>, 'Show the rules'],
      [<Key key="k">M</Key>, 'Mute or unmute'],
      [<Key key="k">?</Key>, 'These shortcuts'],
    ],
  },
  {
    title: 'Biome worlds',
    rows: [
      [
        <>
          <LeftRight />
          <span className="shortcut-or">or</span>
          <Key label="1 to 5">1–5</Key>
        </>,
        'Walk the gecko',
      ],
      [<Key key="k">Esc</Key>, 'World map'],
    ],
  },
  {
    title: 'Wallet’s life',
    rows: [
      [<LeftRight key="k" />, 'Step stops'],
      [<Key key="k">L</Key>, 'Ledger and compare'],
      [<Key key="k">Esc</Key>, 'Close the drawer'],
    ],
  },
];

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ShortcutOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const restore = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    // Capture phase, so the page's own handlers never see the key that closes the guide.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      restore?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  // Every other key stays in the guide, and Tab cycles inside it.
  const contain = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    if (e.key !== 'Tab' || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!first) e.preventDefault();
    else if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="shortcut-scrim" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="shortcut-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={contain}
      >
        <header className="shortcut-head">
          <div>
            <p className="origins-kicker">Field guide</p>
            <h2 id="shortcut-title">Controls</h2>
          </div>
          <button type="button" className="origins-icon-btn" onClick={onClose} aria-label="Close shortcuts">
            <CloseIcon />
          </button>
        </header>
        <div className="shortcut-groups">
          {GROUPS.map((g) => (
            <section key={g.title} className="shortcut-group" aria-label={g.title}>
              <h3>{g.title}</h3>
              <dl>
                {g.rows.map(([keys, action]) => (
                  <div className="shortcut-row" key={action}>
                    <dt>{keys}</dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
