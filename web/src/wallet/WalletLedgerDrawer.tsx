// Origins WalletLedgerDrawer — the analyst's view of a wallet, off the cinematic walk.
//
// Tab 1, the Specimen Ledger: every real token the life tracks (holdings, traded tokens, fossils),
// deduplicated by mint, with its living/fossil status, its value or honest realised result, and a
// GeckoTerminal link. Tab 2 sets this wallet beside one of the three pre-warmed sample wallets.
// Every number comes from a WalletLife the server built; nothing here is estimated or invented.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { SampleWalletMeta, WalletLife } from '../../../shared/types.ts';
import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import { Attribution } from '../components/Attribution.tsx';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { formatBestTradeBig, formatWorstTradeBig, isCrater } from './stops.ts';

export interface WalletLedgerDrawerProps {
  life: WalletLife;
  open: boolean;
  onClose: () => void;
  /** Walk another wallet's story (the compared sample). */
  onWalk: (address: string) => void;
}

type Tab = 'ledger' | 'compare';
type Status = 'living' | 'fossil' | 'sold';
type Filter = 'all' | 'living' | 'fossil';

interface LedgerRow {
  key: string;
  symbol: string;
  name: string;
  mint?: string;
  status: Status;
  /** USD held today (living or fossil holdings). */
  valueUsd?: number;
  /** A realised trade result (best or worst trade). */
  trade?: { pnlUsd: number; roiPct: number; mode: 'pct' | 'usd' };
  athChangePct?: number;
  diedDate?: string;
}

const STATUS_LABEL: Record<Status, string> = { living: 'Living', fossil: 'Fossil', sold: 'Sold' };
const fin = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const ticker = (s: string) => `$${s.toUpperCase()}`;
const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const pct = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n) >= 10 ? Math.round(Math.abs(n)).toLocaleString('en-US') : Math.abs(n).toFixed(1)}%`;
const signedUsd = (n: number) => (n >= 0 ? `+${fmtCompactUsd(n)}` : fmtCompactUsd(n));
/** Inline 14px icons: Outfit has no close or arrow glyphs, and a system-font fallback forces a layout pass on first open. */
const ICON = { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const CloseIcon = () => (
  <svg {...ICON}>
    <path d="M3 3l8 8M11 3l-8 8" />
  </svg>
);
const ExternalIcon = () => (
  <svg {...ICON} className="ledger-icon-inline">
    <path d="M5 3h6v6M11 3L3.5 10.5" />
  </svg>
);
const ArrowIcon = () => (
  <svg {...ICON} className="ledger-icon-inline">
    <path d="M2.5 7h9M8 3.5L11.5 7 8 10.5" />
  </svg>
);
const geckoTerminalUrl = (mint: string) => `https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(mint)}`;

/**
 * Every real token in the life, one row per mint (else per ticker), richest and biggest results first.
 * A row is a Fossil only when the server buried it in `graveyard.fossils`, so the ledger's fossil count
 * agrees with the share card and Compare. Unbought dust (dead or sub-cent holdings with no trade of the
 * wallet's own) is airdropped spam, not a specimen, and stays out of the ledger.
 */
function buildLedger(life: WalletLife): LedgerRow[] {
  const rows = new Map<string, LedgerRow>();
  const keyOf = (mint: string | undefined, symbol: string) => (mint ? `m:${mint}` : `s:${symbol.toUpperCase()}`);
  const buriedMints = new Set(life.graveyard.fossils.map((f) => f.address).filter(Boolean));
  const buriedSymbols = new Set(life.graveyard.fossils.map((f) => f.symbol.toUpperCase()));
  const isBuried = (mint: string | undefined, symbol: string) => (mint ? buriedMints.has(mint) : false) || buriedSymbols.has(symbol.toUpperCase());
  const upsert = (mint: string | undefined, symbol: string, name: string, patch: Partial<LedgerRow>) => {
    if (!symbol) return;
    // A ticker-only entry (no mint) merges into the row that already carries that ticker.
    const bySymbol = !mint ? [...rows.values()].find((r) => r.symbol.toUpperCase() === symbol.toUpperCase()) : undefined;
    const key = bySymbol?.key ?? keyOf(mint, symbol);
    const prev = rows.get(key) ?? { key, symbol, name, mint, status: 'sold' as Status };
    const next: LedgerRow = { ...prev, ...patch, mint: prev.mint ?? mint, name: prev.name || name };
    // Fossil outranks living, living outranks sold; only the graveyard ever grants Fossil.
    const rank = { sold: 0, living: 1, fossil: 2 } as const;
    next.status = rank[patch.status ?? 'sold'] > rank[prev.status] ? patch.status! : prev.status;
    rows.set(key, next);
  };

  for (const h of life.aliveToday.holdings) {
    if (h.isStablecoin) continue; // money, not a specimen
    const mint = h.address || undefined;
    if (isBuried(mint, h.symbol)) {
      upsert(mint, h.symbol, h.name, { status: 'fossil', valueUsd: fin(h.balanceUsd) ? h.balanceUsd : undefined });
      continue;
    }
    const dust = h.isFossil || !fin(h.balanceUsd) || h.balanceUsd < 0.01;
    if (dust) continue; // dead or sub-cent and never buried: spam dust, or a traded token its trade row covers
    upsert(mint, h.symbol, h.name, { status: 'living', valueUsd: h.balanceUsd });
  }
  for (const f of life.graveyard.fossils) {
    upsert(f.address || undefined, f.symbol, f.name, { status: 'fossil', athChangePct: fin(f.athChangePct) ? f.athChangePct : undefined, diedDate: f.diedDate });
  }
  // The wallet's own basis: 'usd' when sold tokens arrived by transfer, so a % has no cost basis.
  const mode = life.bestTrade?.roiMode ?? 'pct';
  const b = life.bestTrade;
  if (b) upsert(b.address || undefined, b.symbol, b.name, { trade: { pnlUsd: b.pnlUsd, roiPct: b.roiPct, mode: b.roiMode } });
  const w = life.worstTrade;
  if (w) upsert(w.address || undefined, w.symbol, w.name, { trade: { pnlUsd: w.pnlUsd, roiPct: w.roiPct, mode } });
  const first = life.firstCreature;
  if (first) upsert(undefined, first.symbol, first.name, {}); // its first buy: a real specimen

  const activity = (r: LedgerRow) => (r.trade && fin(r.trade.pnlUsd) ? Math.abs(r.trade.pnlUsd) : 0);
  return [...rows.values()].sort(
    (x, y) => (y.valueUsd ?? -1) - (x.valueUsd ?? -1) || activity(y) - activity(x) || x.symbol.localeCompare(y.symbol),
  );
}

/** A row's right-hand figures: what it is worth today, else its honest realised result. */
function rowFigures(r: LedgerRow): { main: string; sub: string; tone?: 'up' | 'down' } {
  if (fin(r.valueUsd) && r.valueUsd >= 0.01) {
    const sub = r.trade ? tradeLine(r.trade) : r.status === 'fossil' ? 'held, no longer trades' : 'held today';
    return { main: fmtCompactUsd(r.valueUsd), sub };
  }
  if (r.trade) {
    const t = r.trade;
    const usd = t.mode === 'usd' || !fin(t.roiPct);
    const v = usd ? t.pnlUsd : t.roiPct;
    if (fin(v)) return { main: usd ? signedUsd(v) : pct(v), sub: usd ? 'realised PnL' : 'matched ROI', tone: v >= 0 ? 'up' : 'down' };
  }
  if (r.status === 'fossil') {
    if (fin(r.athChangePct)) return { main: pct(r.athChangePct), sub: 'from its ATH', tone: 'down' };
    if (r.diedDate) return { main: '—', sub: `died ${fmtDateStr(r.diedDate)}` };
  }
  return { main: '—', sub: r.status === 'sold' ? 'traded, no longer held' : 'no price today' };
}

function tradeLine(t: NonNullable<LedgerRow['trade']>): string {
  if (t.mode === 'usd' || !fin(t.roiPct)) return fin(t.pnlUsd) ? `${signedUsd(t.pnlUsd)} realised` : 'held today';
  return `${pct(t.roiPct)} matched ROI`;
}

// --- Compare --------------------------------------------------------------------------------------

interface Fetched {
  life?: WalletLife;
  error?: string;
}

function survivalText(l: WalletLife): string {
  const s = l.survivalBenchmark;
  if (!s || s.tokensBoughtCount <= 0 || !fin(s.walletSurvivalPct) || !fin(s.solanaDay30AvgPct)) return 'Not measured';
  return `${Math.round(s.walletSurvivalPct)}% vs ${Math.round(s.solanaDay30AvgPct)}%`;
}

function compareRows(l: WalletLife): Array<[string, string]> {
  const best = l.bestTrade;
  const worst = l.worstTrade;
  // The ledger's own living rule (no stablecoins, spam dust or fossils), so Compare's count matches "N living".
  const living = buildLedger(l).filter((r) => r.status === 'living').length;
  return [
    ['Wallet age', `${l.daysAlive.toLocaleString('en-US')} days · since ${fmtDateStr(l.hatchDate)}`],
    ['Survival vs Solana 30d launch avg', survivalText(l)],
    ['Holdings today', `${fmtCompactUsd(l.aliveToday.totalValueUsd)} · ${living.toLocaleString('en-US')} ${living === 1 ? 'token' : 'tokens'}`],
    ['Fossils collected', l.graveyard.totalBuried.toLocaleString('en-US')],
    ['Best trade', best ? `${ticker(best.symbol)} ${formatBestTradeBig(best)}` : 'None yet'],
    ['Worst trade', isCrater(worst) ? `${ticker(worst.symbol)} ${formatWorstTradeBig(worst)}` : 'Not a single crater'],
  ];
}

function Species({ l }: { l: WalletLife }) {
  const id = l.persona.primary.id as CreatureKey;
  const art = ART[id];
  return (
    <div className="ledger-species">
      {art && (
        <svg viewBox={art.viewBox} aria-hidden="true">
          <ArtSprite name={id} />
        </svg>
      )}
      <strong>{l.persona.primary.name}</strong>
    </div>
  );
}

function CompareCard({ a, b, aName, bName, onWalk }: { a: WalletLife; b: WalletLife; aName: string; bName: string; onWalk: () => void }) {
  const ra = compareRows(a);
  const rb = compareRows(b);
  return (
    <div className="ledger-compare-card">
      <div className="ledger-compare-head">
        <span>{aName}</span>
        <span>{bName}</span>
      </div>
      <div className="ledger-compare-row">
        <span className="ledger-compare-k">Primary species</span>
        <Species l={a} />
        <Species l={b} />
      </div>
      {ra.map(([k, va], i) => (
        <div className="ledger-compare-row" key={k}>
          <span className="ledger-compare-k">{k}</span>
          <span className="ledger-compare-v">{va}</span>
          <span className="ledger-compare-v">{rb[i][1]}</span>
        </div>
      ))}
      <div className="ledger-compare-foot">
        <button type="button" className="origins-pill origins-pill-sm ledger-walk" onClick={onWalk}>
          Walk this wallet <ArrowIcon />
        </button>
      </div>
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// --- The drawer -----------------------------------------------------------------------------------

export function WalletLedgerDrawer({ life, open, onClose, onWalk }: WalletLedgerDrawerProps) {
  const [tab, setTab] = useState<Tab>('ledger');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [samples, setSamples] = useState<SampleWalletMeta[] | null>(null);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [fetched, setFetched] = useState<Record<string, Fetched>>({});
  const panelRef = useRef<HTMLElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  const ledger = useMemo(() => buildLedger(life), [life]);
  const living = ledger.filter((r) => r.status === 'living').length;
  // The server's count (the share card's and Compare's); the graveyard list itself is capped at 20.
  const fossils = life.graveyard.totalBuried;
  const fossilRows = ledger.filter((r) => r.status === 'fossil').length;
  const q = query.trim().toLowerCase();
  const shown = ledger.filter(
    (r) => (filter === 'all' || r.status === filter) && (!q || r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.mint?.toLowerCase() === q),
  );
  const bench = life.survivalBenchmark;
  const benchLine =
    bench && bench.tokensBoughtCount > 0 && fin(bench.walletSurvivalPct) && fin(bench.solanaDay30AvgPct)
      ? `${Math.round(bench.walletSurvivalPct)}% survival vs Solana 30d avg ${Math.round(bench.solanaDay30AvgPct)}%`
      : null;

  // Escape closes; focus moves in on open and back to the trigger on close.
  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      restoreRef.current?.focus?.();
    };
  }, [open, onClose]);

  // The sample list loads once, as the walk mounts (before any open): it names a sample wallet in the
  // title from the drawer's very first frame, and feeds Compare.
  useEffect(() => {
    if (samples !== null) return;
    let cancelled = false;
    fetch('/api/samples', { headers: { accept: 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error('Sample wallets are still warming up.');
        return r.json() as Promise<SampleWalletMeta[]>;
      })
      .then((list) => {
        if (cancelled) return;
        setSamples(list);
        setPicked((p) => p ?? list.find((s) => s.address !== life.address)?.address ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setSamplesError(err instanceof Error ? err.message : 'Could not load sample wallets.');
      });
    return () => {
      cancelled = true;
    };
  }, [samples, life.address]);

  // A picked sample's life is fetched once Compare is open, and kept for the drawer's lifetime.
  useEffect(() => {
    if (tab !== 'compare' || !picked || fetched[picked]) return;
    const address = picked;
    setFetched((f) => ({ ...f, [address]: {} }));
    fetch(`/api/wallet/${encodeURIComponent(address)}`, { headers: { accept: 'application/json' } })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as WalletLife | { error?: string };
        if (!r.ok || !('hatchDate' in body)) throw new Error('error' in body && body.error ? body.error : 'CoinGecko could not read this wallet right now.');
        setFetched((f) => ({ ...f, [address]: { life: body as WalletLife } }));
      })
      .catch((err: unknown) => {
        setFetched((f) => ({ ...f, [address]: { error: err instanceof Error ? err.message : 'Could not read this wallet.' } }));
      });
  }, [tab, picked, fetched]);

  if (!open) return null;

  // Keys typed in the drawer stay in it, and Tab cycles inside it: focus never reaches the walk behind.
  const contain = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') return;
    e.stopPropagation();
    if (e.key !== 'Tab' || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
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
  const others = samples?.filter((s) => s.address !== life.address) ?? null;
  const sample = others?.find((s) => s.address === picked) ?? null;
  const other = picked ? fetched[picked] : undefined;
  // A sample wallet keeps its friendly name, including after "Walk this wallet".
  const sampleName = life.label ?? samples?.find((s) => s.address === life.address)?.label;
  const youName = `${sampleName ?? 'This wallet'} · ${shortAddr(life.address)}`;

  return createPortal(
    <div className="ledger-scrim" role="presentation" onClick={onClose}>
      <aside
        ref={panelRef}
        className="ledger-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Ledger and compare"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={contain}
      >
        <header className="ledger-head">
          <div>
            <p className="ledger-kicker">Specimen ledger</p>
            <h2>{youName}</h2>
          </div>
          <button type="button" className="origins-icon-btn" onClick={onClose} aria-label="Close ledger">
            <CloseIcon />
          </button>
        </header>

        <div className="ledger-tabs" role="tablist" aria-label="Ledger views">
          {(['ledger', 'compare'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
              {t === 'ledger' ? 'Specimens' : 'Compare wallets'}
            </button>
          ))}
        </div>

        {tab === 'ledger' ? (
          <div className="ledger-body" role="tabpanel">
            <p className="ledger-summary">
              {living} living · {fossils} {fossils === 1 ? 'fossil' : 'fossils'}
              {benchLine && <> · {benchLine}</>}
              {fossils > fossilRows && <> · largest {fossilRows} fossils listed</>}
            </p>
            <div className="ledger-controls">
              <input
                type="search"
                className="ledger-search"
                placeholder="Search ticker or name"
                aria-label="Search tokens"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="ledger-chips" role="group" aria-label="Filter by status">
                {(['all', 'living', 'fossil'] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>
                    {f === 'all' ? 'All' : f === 'living' ? 'Living' : 'Fossils'}
                  </button>
                ))}
              </div>
            </div>
            <div className="ledger-colhead" aria-hidden>
              <span>Token</span>
              <span>Value / result</span>
            </div>
            <ul className="ledger-list">
              {shown.map((r) => {
                const fig = rowFigures(r);
                return (
                  <li key={r.key} className="ledger-row">
                    <div className="ledger-row-id">
                      <span className="ledger-row-top">
                        <strong>{ticker(r.symbol)}</strong>
                        <span className={`ledger-status ledger-status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                      </span>
                      <span className="ledger-row-sub">
                        {r.name}
                        {r.mint && (
                          <>
                            {' · '}
                            <a href={geckoTerminalUrl(r.mint)} target="_blank" rel="noopener noreferrer">
                              GeckoTerminal <ExternalIcon />
                            </a>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="ledger-row-fig">
                      <strong className={fig.tone ? `is-${fig.tone}` : undefined}>{fig.main}</strong>
                      <span>{fig.sub}</span>
                    </div>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="ledger-empty">{ledger.length === 0 ? 'No tokens tracked for this wallet yet.' : 'No tokens match.'}</li>}
            </ul>
          </div>
        ) : (
          <div className="ledger-body" role="tabpanel">
            <p className="ledger-summary">Set this wallet beside one of the three sample wallets.</p>
            <div className="ledger-chips" role="group" aria-label="Compare with">
              {(others ?? []).map((s) => (
                <button key={s.address} type="button" aria-pressed={picked === s.address} className={picked === s.address ? 'is-on' : ''} onClick={() => setPicked(s.address)}>
                  {s.label}
                </button>
              ))}
            </div>
            {others === null && !samplesError && <p className="ledger-note">Finding the sample wallets…</p>}
            {samplesError && <p className="ledger-note">{samplesError}</p>}
            {others?.length === 0 && <p className="ledger-note">No other sample wallets to compare.</p>}
            {sample && other?.error && <p className="ledger-note">{other.error}</p>}
            {sample && other && !other.life && !other.error && <p className="ledger-note">Reading {sample.label}…</p>}
            {sample && other?.life && (
              <CompareCard a={life} b={other.life} aName={sampleName ?? shortAddr(life.address)} bName={sample.label} onWalk={() => onWalk(sample.address)} />
            )}
          </div>
        )}

        <footer className="ledger-foot">
          <Attribution variant="compact" />
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
