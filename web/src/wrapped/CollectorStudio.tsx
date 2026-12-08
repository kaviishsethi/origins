// CollectorStudio: the one place a deck leaves the app (PNG, MP4/WebM film, caption, X post).
//
// Layout follows real export sheets (Smartist "Export Options", ReLens "Photo Export Options"): the live
// preview first, then labelled rows (format tiles drawn in their own aspect, style, palette, privacy),
// then the primary action. Built on a native <dialog> with showModal(), so focus trap, inert backdrop and
// Escape come from the platform. Escape during a film render cancels the render instead of closing.
// Privacy flows through one sanitized deck: the preview, PNG, caption, X post and film all read it. It is
// controlled when the caller passes `privacy` (so the rest of the pack can honour it too), local otherwise.
// Each export snapshots the selection when it starts, so changing a control mid-render never changes the file.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactElement } from 'react';

import type { WorldData } from '../../../shared/types.ts';
import { useViewport } from '../hooks/useViewport.ts';
import { saveBlob } from '../short/engine/exporter.ts';
import {
  buildCollectorCardSvg,
  downloadCollectorCard,
  getStrataDrawnMilestoneLabels,
  sanitizeDeckForExport,
  type CardExportFormat,
  type CollectorPrivacy,
  type CollectorStyle,
} from './exportCollectorCard.ts';
import { preferredFilmFormat } from '../short/engine/exporter.ts';
import { canExportWrappedFilm, exportWrappedFilm, type WrappedFilmHandle } from './wrappedFilm.ts';
import { PALETTES, type CardPalette, type WrappedDeck } from './wrappedDeck.ts';

export interface CollectorStudioProps {
  deck: WrappedDeck;
  world: WorldData;
  open: boolean;
  onClose: () => void;
  /** Controlled wallet privacy. Omit it and the studio keeps its own. */
  privacy?: CollectorPrivacy;
  onPrivacyChange?: (next: CollectorPrivacy) => void;
}

const FORMATS: ReadonlyArray<{ id: CardExportFormat; name: string; w: number; h: number }> = [
  { id: '9:16', name: 'Story', w: 9, h: 16 },
  { id: '4:5', name: 'Portrait', w: 4, h: 5 },
  { id: '1:1', name: 'Square', w: 1, h: 1 },
  { id: '16:9', name: 'Wide', w: 16, h: 9 },
];

// One-word chips keep all three on a single line at 390px; the full name rides along as the tooltip.
const STYLES: ReadonlyArray<{ id: CollectorStyle; name: string; full: string }> = [
  { id: 'holo', name: 'Holo', full: 'Holo Card' },
  { id: 'strata', name: 'Strata', full: 'Strata Poster' },
  { id: 'specimen', name: 'Specimen', full: 'Specimen Plate' },
];

type SwatchKey = 'finale' | 'summit' | 'velocity' | 'solanaOne' | 'alpenglow';
const SWATCHES: ReadonlyArray<{ id: SwatchKey; name: string; palette: CardPalette }> = [
  { id: 'finale', name: 'Finale gold', palette: PALETTES.finale },
  { id: 'summit', name: 'Summit dusk', palette: PALETTES.summit },
  { id: 'velocity', name: 'Velocity', palette: PALETTES.velocity },
  { id: 'solanaOne', name: 'Solana 1.0', palette: PALETTES.solanaOne },
  { id: 'alpenglow', name: 'Alpenglow', palette: PALETTES.alpenglow },
];

const SR_ONLY: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const NO_PRIVACY: CollectorPrivacy = { hideAmounts: false, hideAddress: false };

/**
 * The share link. Any privacy switch drops `?wallet=`: the link would otherwise open the full, unhidden
 * pack (address and amounts), undoing whatever the card hides.
 */
function shareLink(deck: WrappedDeck, privacy: CollectorPrivacy): string {
  const url = new URL('/wrapped', window.location.origin);
  if (deck.kind === 'wallet' && deck.address && !privacy.hideAmounts && !privacy.hideAddress) {
    url.searchParams.set('wallet', deck.address);
  }
  return url.href;
}

/** Ratio icon: the format's true proportions, longest side 16px (centred in a fixed 18px box). */
function ratioIconSize(w: number, h: number): { width: number; height: number } {
  const max = 16;
  const scale = max / Math.max(w, h);
  return { width: Math.max(8, Math.round(w * scale)), height: Math.max(8, Math.round(h * scale)) };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea copy for browsers that deny the Clipboard API.
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position: fixed; opacity: 0';
  const focused = document.activeElement as HTMLElement | null;
  // Inside a modal <dialog>, only its subtree is focusable: append there so select() works.
  (focused?.closest('dialog') ?? document.body).appendChild(field);
  try {
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    focused?.focus();
  }
}

/** Scope the exporter's ids (cc-*) to this preview so they never collide with other SVGs on the page. */
function scopeSvg(svg: string, scope: string): string {
  return svg
    .replace(/<svg\b([^>]*)>/, (_m, attrs: string) =>
      `<svg${attrs.replace(/\swidth="[^"]*"/, ' width="100%"').replace(/\sheight="[^"]*"/, ' height="100%"')}>`)
    .replace(/\bid="cc-/g, `id="${scope}cc-`)
    .replace(/#cc-/g, `#${scope}cc-`);
}

type Note = { ok: boolean; text: string } | null;
type FilmState = { progress: number; label: string } | null;

export function CollectorStudio({
  deck,
  world,
  open,
  onClose,
  privacy: privacyProp,
  onPrivacyChange,
}: CollectorStudioProps): ReactElement {
  const { reducedMotion } = useViewport();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const scope = useMemo(() => `s${titleId.replace(/[^a-zA-Z0-9]/g, '')}-`, [titleId]);
  const isWallet = deck.kind === 'wallet';

  const [format, setFormat] = useState<CardExportFormat>(() =>
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? '9:16' : '4:5');
  const [style, setStyle] = useState<CollectorStyle>('holo');
  const [swatch, setSwatch] = useState<SwatchKey>('finale');
  const [localPrivacy, setLocalPrivacy] = useState<CollectorPrivacy>(NO_PRIVACY);
  const privacy = privacyProp ?? localPrivacy;
  const setPrivacy = (patch: Partial<CollectorPrivacy>) => {
    const next = { ...privacy, ...patch };
    if (privacyProp === undefined) setLocalPrivacy(next);
    onPrivacyChange?.(next);
  };
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [film, setFilm] = useState<FilmState>(null);
  const filmRef = useRef<WrappedFilmHandle | null>(null);
  const noteTimer = useRef(0);

  // MP4 when the recorder can mux it, WebM otherwise; null (no recorder, AudioContext or
  // canvas.captureStream) hides the film action entirely.
  const filmFmt = useMemo(() => (canExportWrappedFilm() ? preferredFilmFormat() : null), []);
  const filmSupported = filmFmt !== null;
  const palette = SWATCHES.find((s) => s.id === swatch)?.palette ?? PALETTES.finale;
  // Privacy switches only exist for wallet packs; a Solana pack always exports as-is.
  const activePrivacy = useMemo<CollectorPrivacy>(
    () => (isWallet ? privacy : NO_PRIVACY),
    [isWallet, privacy],
  );
  const exportOptions = useMemo(() => ({ style, palette, privacy: activePrivacy }), [style, palette, activePrivacy]);
  const safeDeck = useMemo(() => sanitizeDeckForExport(deck, activePrivacy), [deck, activePrivacy]);

  const previewSvg = useMemo(
    () => (open ? scopeSvg(buildCollectorCardSvg(deck, world, '', format, exportOptions), scope) : ''),
    [open, deck, world, format, exportOptions, scope],
  );

  // Confirmations fade; errors stay until the next action so they can be read.
  const flash = useCallback((n: Note) => {
    setNote(n);
    window.clearTimeout(noteTimer.current);
    if (n?.ok) noteTimer.current = window.setTimeout(() => setNote(null), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const cancelFilm = useCallback(() => {
    filmRef.current?.cancel();
    filmRef.current = null;
    setFilm(null);
  }, []);
  // Never leave a render running behind a closed or unmounted studio.
  useEffect(() => () => filmRef.current?.cancel(), []);
  useEffect(() => {
    if (!open && filmRef.current) cancelFilm();
  }, [open, cancelFilm]);

  // Native modal: open/close follows the prop; focus returns to whatever opened the studio.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      restoreFocus.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      restoreFocus.current?.focus?.();
    }
  }, [open]);

  const requestClose = useCallback(() => {
    if (filmRef.current) {
      cancelFilm();
      return;
    }
    onClose();
  }, [cancelFilm, onClose]);

  // ---- Actions ---------------------------------------------------------------------------
  const savePng = async () => {
    if (busy) return;
    const job = { format, options: exportOptions }; // frozen for this save
    setBusy(true);
    setNote(null);
    try {
      await downloadCollectorCard(deck, world, job.format, undefined, job.options);
      flash({ ok: true, text: `Saved ${job.format} PNG` });
    } catch (err) {
      flash({ ok: false, text: err instanceof Error ? err.message : 'Could not save the PNG.' });
    } finally {
      setBusy(false);
    }
  };

  // The link gets its own line, both in the preview box and in what Copy Caption puts on the clipboard.
  const caption = useMemo(() => `${safeDeck.shareText}\n${shareLink(deck, activePrivacy)}`, [safeDeck, deck, activePrivacy]);

  const copyCaption = async () => {
    flash((await copyText(caption)) ? { ok: true, text: 'Caption copied' } : { ok: false, text: 'Could not copy the caption.' });
  };

  const postX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(safeDeck.shareText)}&url=${encodeURIComponent(shareLink(deck, activePrivacy))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const exportFilm = () => {
    if (filmRef.current || !filmFmt) return;
    const job = { format, palette, privacy: activePrivacy }; // frozen for this render
    const ext = filmFmt.ext;
    setNote(null);
    setFilm({ progress: 0, label: 'Preparing film…' });
    // The exporter reports progress synchronously before it returns, so the callback must never
    // read a binding that is still uninitialised: `handle` starts null and progress waits for it.
    let handle: WrappedFilmHandle | null = null;
    const started = exportWrappedFilm(deck, world, {
      ...job,
      onProgress: (progress, label) => {
        if (handle !== null && filmRef.current === handle) setFilm({ progress, label });
      },
    });
    handle = started;
    filmRef.current = started;
    started.done.then(
      (result) => {
        if (filmRef.current !== started) return; // cancelled or superseded
        filmRef.current = null;
        setFilm(null);
        if (result) {
          saveBlob(result.blob, result.filename || `solana-wrapped-${job.format.replace(':', 'x')}.${ext}`);
          flash({ ok: true, text: 'Film saved' });
        }
      },
      (err: unknown) => {
        if (filmRef.current !== started) return;
        filmRef.current = null;
        setFilm(null);
        flash({ ok: false, text: err instanceof Error ? err.message : 'Could not render the film.' });
      },
    );
  };

  // ---- Preview tilt (pointer only; written straight to CSS vars, no re-render) ---------------
  const onTilt = (e: PointerEvent<HTMLDivElement>) => {
    const el = tiltRef.current;
    if (!el || reducedMotion || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--tilt-x', `${(px * 8).toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${(-py * 8).toFixed(2)}deg`);
  };
  const resetTilt = () => {
    tiltRef.current?.style.setProperty('--tilt-x', '0deg');
    tiltRef.current?.style.setProperty('--tilt-y', '0deg');
  };

  const exporting = film !== null;
  const fmt = FORMATS.find((f) => f.id === format) ?? FORMATS[1];
  const styleName = STYLES.find((s) => s.id === style)?.full ?? 'Holo Card';
  // What a sighted visitor reads on the card, from the same sanitized deck the exporter draws (the
  // preview always shows the final card), so hidden amounts or addresses stay hidden here too. Each
  // style prints a different set of fields, so the label lists only what the selected style draws.
  const previewLabel = useMemo(() => {
    const card = safeDeck.cards.at(-1);
    const head = `${fmt.name} ${format} ${styleName} preview`;
    if (!card) return head;
    const tier = card.rarity === 'holo' ? safeDeck.holoTier : card.rarityLabel;
    const stats = card.stats.slice(0, 4).map(({ label, value }) => `${label}: ${value}`).join('; ');
    let parts: string[];
    if (style === 'strata') {
      // Only the milestone pins this format's ridge actually draws; pins dropped for room go unannounced.
      const ridge = getStrataDrawnMilestoneLabels(deck, world, format, activePrivacy).join('; ');
      parts = [safeDeck.packEdition, card.title, [card.heroValue, card.heroSub].filter(Boolean).join(', '), ridge && `Milestones: ${ridge}`];
    } else if (style === 'specimen') {
      // A wallet finale prints its species title as the hero in place of the figure.
      const hero = card.rarity === 'holo' && safeDeck.kind === 'wallet' ? '' : card.heroValue;
      parts = [safeDeck.packEdition, tier, card.title, [hero, card.heroSub].filter(Boolean).join(', '), stats];
    } else {
      // Trait chips only appear on the portrait holo layout; 16:9 holo has no room for them.
      const traits = format === '16:9' ? '' : (card.traits ?? []).slice(0, 2).join(', ');
      parts = [safeDeck.packEdition, tier, card.title, [card.heroValue, card.heroSub].filter(Boolean).join(', '), traits && `Traits: ${traits}`, stats];
    }
    return [head, ...parts].filter((part) => part && part.trim().length > 0).join('. ');
  }, [safeDeck, deck, world, style, fmt.name, format, styleName, activePrivacy]);

  return (
    <dialog
      ref={dialogRef}
      className="wr-studio"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // Escape: cancel a running render first, close otherwise
        requestClose();
      }}
      onClose={() => {
        if (open) onClose(); // closed by the platform (e.g. form method=dialog): keep the prop in sync
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !exporting) onClose(); // backdrop click
      }}
      // Keys typed inside the studio never reach the deck's page shortcuts behind it.
      onKeyDown={(e) => e.stopPropagation()}
    >
      {open && (
        <div className="wr-studio-sheet">
          <header className="wr-studio-head">
            <h2 id={titleId} className="wr-studio-title">Collector Studio</h2>
            <button type="button" className="wr-studio-close" onClick={requestClose} aria-label={exporting ? 'Cancel film export' : 'Close Collector Studio'}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </header>

          <div className="wr-studio-body">
            <div className="wr-studio-stage">
              <div
                ref={tiltRef}
                className="wr-studio-preview"
                onPointerMove={onTilt}
                onPointerLeave={resetTilt}
                style={{
                  // Fill the stage's width; tall formats stop where their height meets --studio-preview-h
                  // (set per breakpoint in wrapped.css), and the width cap keeps the ratio there, so the
                  // card fits on first paint with no measuring.
                  width: '100%',
                  height: 'auto',
                  aspectRatio: `${fmt.w} / ${fmt.h}`,
                  maxWidth: `min(100%, calc(var(--studio-preview-h, 480px) * ${fmt.w / fmt.h}))`,
                  maxHeight: 'var(--studio-preview-h, 480px)',
                  transform: 'perspective(1000px) rotateX(var(--tilt-y, 0deg)) rotateY(var(--tilt-x, 0deg))',
                } as CSSProperties}
                role="img"
                aria-label={previewLabel}
                // The SVG is produced by our own exporter from deck data, with every text field escaped there.
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
            </div>

            <div className="wr-studio-controls">
              <fieldset className="wr-studio-group">
                <legend className="wr-studio-label">Format</legend>
                <div className="wr-studio-seg is-format">
                  {FORMATS.map((f) => (
                    <label key={f.id} className={`wr-studio-option${format === f.id ? ' is-on' : ''}`}>
                      <input type="radio" name={`${scope}format`} value={f.id} checked={format === f.id} onChange={() => setFormat(f.id)} disabled={exporting} style={SR_ONLY} />
                      <span
                        className="wr-studio-ratio-box"
                        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, flex: 'none' }}
                        aria-hidden="true"
                      >
                        <span className="wr-studio-ratio" style={ratioIconSize(f.w, f.h)} />
                      </span>
                      <span className="wr-studio-option-name">{f.name}</span>
                      <span className="wr-studio-option-sub wr-tab">{f.id}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="wr-studio-group">
                <legend className="wr-studio-label">Style</legend>
                <div className="wr-studio-seg is-style">
                  {STYLES.map((s) => (
                    <label key={s.id} className={`wr-studio-option${style === s.id ? ' is-on' : ''}`} title={s.full}>
                      <input type="radio" name={`${scope}style`} value={s.id} checked={style === s.id} onChange={() => setStyle(s.id)} disabled={exporting} aria-label={s.full} style={SR_ONLY} />
                      <span className="wr-studio-option-name">{s.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="wr-studio-group">
                <legend className="wr-studio-label">Palette</legend>
                <div className="wr-studio-swatches">
                  {SWATCHES.map((sw) => (
                    <label key={sw.id} className={`wr-studio-swatch${swatch === sw.id ? ' is-on' : ''}`} title={sw.name}>
                      <input type="radio" name={`${scope}palette`} value={sw.id} checked={swatch === sw.id} onChange={() => setSwatch(sw.id)} disabled={exporting} aria-label={sw.name} style={SR_ONLY} />
                      <span
                        className="wr-studio-swatch-dot"
                        aria-hidden="true"
                        style={{
                          '--sw1': sw.palette[0],
                          '--sw2': sw.palette[1],
                          '--sw3': sw.palette[2],
                          display: 'inline-block',
                          width: 'var(--sw-size, 28px)',
                          height: 'var(--sw-size, 28px)',
                          borderRadius: '50%',
                          background: `conic-gradient(from 210deg, ${sw.palette[0]} 0 120deg, ${sw.palette[1]} 0 240deg, ${sw.palette[2]} 0)`,
                        } as CSSProperties}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>

              {isWallet && (
                <fieldset className="wr-studio-group">
                  <legend className="wr-studio-label">Privacy</legend>
                  <div className="wr-studio-switches">
                    <label className="wr-studio-switch">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={privacy.hideAmounts}
                        onChange={(e) => setPrivacy({ hideAmounts: e.target.checked })}
                        disabled={exporting}
                        style={SR_ONLY}
                      />
                      <span className="wr-studio-switch-track" aria-hidden="true"><span className="wr-studio-switch-thumb" /></span>
                      <span className="wr-studio-switch-name">Hide $ amounts</span>
                    </label>
                    <label className="wr-studio-switch">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={privacy.hideAddress}
                        onChange={(e) => setPrivacy({ hideAddress: e.target.checked })}
                        disabled={exporting}
                        style={SR_ONLY}
                      />
                      <span className="wr-studio-switch-track" aria-hidden="true"><span className="wr-studio-switch-thumb" /></span>
                      <span className="wr-studio-switch-name">Hide address</span>
                    </label>
                  </div>
                </fieldset>
              )}

              {/* The exact text Copy Caption shares (privacy already applied), so nothing leaves unseen. */}
              <div
                className="wr-studio-caption-box"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid rgba(244, 241, 234, 0.12)',
                  background: 'rgba(8, 6, 26, 0.55)',
                  minWidth: 0,
                }}
              >
                <span className="wr-studio-label" style={{ textTransform: 'uppercase' }}>Caption</span>
                <p
                  className="wr-studio-caption-text"
                  style={{
                    margin: 0,
                    font: '500 11.5px/1.42 var(--font)',
                    color: 'rgba(244, 241, 234, 0.78)',
                    whiteSpace: 'pre-line',
                    maxHeight: '90px',
                    overflowY: 'auto',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {caption}
                </p>
              </div>

              {/* Anchored to the column's foot on desktop, so spare height sits above the actions, not below. */}
              <div className="wr-studio-actions" style={{ marginTop: 'auto' }}>
                {filmFmt && (
                  exporting ? (
                    <div className="wr-studio-film is-running">
                      <div
                        className="wr-studio-progress"
                        role="progressbar"
                        aria-label="Film render"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(film.progress * 100)}
                        aria-valuetext={film.label}
                      >
                        <span className="wr-studio-progress-fill" style={{ transform: `scaleX(${Math.max(0.02, film.progress).toFixed(3)})`, transformOrigin: 'left center' }} />
                      </div>
                      <span className="wr-studio-progress-label wr-tab" aria-live="polite">{film.label}</span>
                      <button type="button" className="wr-studio-btn is-ghost" onClick={cancelFilm}>Cancel</button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="wr-studio-btn is-primary"
                      onClick={exportFilm}
                      disabled={busy}
                    >
                      Export highlight film (.{filmFmt.ext})
                    </button>
                  )
                )}
                <div className="wr-studio-secondary">
                  <button type="button" className={`wr-studio-btn${filmSupported ? '' : ' is-primary'}`} onClick={savePng} disabled={busy || exporting}>
                    {busy ? 'Saving…' : 'Save PNG'}
                  </button>
                  <button type="button" className="wr-studio-btn" onClick={copyCaption} disabled={exporting}>Copy Caption</button>
                  <button type="button" className="wr-studio-btn" onClick={postX} disabled={exporting}>Post caption on X</button>
                </div>
                <p className={`wr-studio-note${note ? (note.ok ? ' is-ok' : ' is-error') : ''}`} role="status" aria-live="polite">
                  {note?.text ?? ''}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
