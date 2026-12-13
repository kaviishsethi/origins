// Origins WalletLedgerDrawer — the analyst's view of a wallet, off the cinematic walk.
//
// The Specimen Ledger: every real token the life tracks (holdings, traded tokens, fossils),
// deduplicated by mint, with its living/fossil status, its value or honest realised result, and a
// GeckoTerminal link.
// Every number comes from a WalletLife the server built; nothing here is estimated or invented.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { WalletLife } from '../../../shared/types.ts';
import { Attribution } from '../components/Attribution.tsx';
import { CloseIcon, ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import '../styles/wallet.css';

export interface WalletLedgerDrawerProps {
  life: WalletLife;
  open: boolean;
  onClose: () => void;
}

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
const geckoTerminalUrl = (mint: string) => `https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(mint)}`;

/**
 * Every real token in the life, one row per mint (else per ticker), richest and biggest results first.
 * A row is a Fossil only when the server buried it in `graveyard.fossils`, so the ledger's fossil count
 * agrees with the share card. Unbought dust (dead or sub-cent holdings with no trade of the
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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// --- The drawer -----------------------------------------------------------------------------------

export function WalletLedgerDrawer({ life, open, onClose }: WalletLedgerDrawerProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  const ledger = useMemo(() => buildLedger(life), [life]);
  const living = ledger.filter((r) => r.status === 'living').length;
  // The server's count (the share card's); the graveyard list itself is capped at 20.
  const fossils = life.graveyard.totalBuried;
  const fossilRows = ledger.filter((r) => r.status === 'fossil').length;
  const q = query.trim().toLowerCase();
  const shown = ledger.filter(
    (r) => (filter === 'all' || r.status === filter) && (!q || r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.mint?.toLowerCase() === q),
  );
  const partial = [
    life.dataCoverage.holdingsPartial && 'holdings',
    life.dataCoverage.pnlPartial && 'trade positions',
    life.yearInReview?.truncated && 'swaps',
    life.yearInReview?.transfersTruncated && 'transfers',
  ].filter(Boolean);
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

  return createPortal(
    <div className="ledger-scrim" role="presentation" onClick={onClose}>
      <aside
        ref={panelRef}
        className="ledger-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Specimen ledger"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={contain}
      >
        <header className="ledger-head">
          <div>
            <p className="ledger-kicker">Specimen ledger</p>
            <h2>{shortAddr(life.address)}</h2>
          </div>
          <button type="button" className="origins-icon-btn" onClick={onClose} aria-label="Close ledger">
            <CloseIcon />
          </button>
        </header>

        <div className="ledger-body">
          <p className="ledger-summary">
            {living} living · {fossils} {fossils === 1 ? 'fossil' : 'fossils'}
            {benchLine && <> · {benchLine}</>}
            {fossils > fossilRows && <> · largest {fossilRows} fossils listed</>}
          </p>
          {partial.length > 0 && <p className="ledger-summary">Incomplete history for {partial.join(', ')}.</p>}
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
                            GeckoTerminal <ExternalLinkIcon className="ledger-icon-inline" />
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

        <footer className="ledger-foot">
          <Attribution variant="compact" />
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
