// Small read-only helpers over the Extinction Lab and First Cities payloads, shared by the Lab, its
// embeds and its PNG cards, so every surface prints the same number the same way.

import type { DexId, DexSurvivalReport, DexUsage24h, ExtinctionLabData, OffHoursAsset, RwaBiomeData, SolanaRwaAsset, SurvivalCohort } from '../../../shared/types.ts';
import { fmtDateStr } from '../world/terrain.ts';

export const snapshotUtc = (date: string) => new Date(date).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

export const DEX_IDS: readonly DexId[] = ['meteora', 'orca', 'pump-fun', 'raydium', 'pumpswap'];

export function isDexId(v: string | null | undefined): v is DexId {
  return !!v && (DEX_IDS as readonly string[]).includes(v);
}

/** Ranked by Day-30 survival, ties broken by Today (the server's own ranking rule). */
export function rankDexes(lab: ExtinctionLabData): DexSurvivalReport[] {
  return [...lab.dexes].sort((a, b) => b.day30RatePct - a.day30RatePct || b.todayRatePct - a.todayRatePct);
}

/** A DEX's 24 h volume: protocol-wide across all its pools (DeFiLlama) when measured, else its top-pool CoinGecko sum. */
export const dexVolume24h = (d: DexSurvivalReport): number => d.usage24h?.protocolVolume24hUsd ?? d.usage24h?.volume24hUsd ?? 0;

/** Whether the DEX's volume and fees are protocol-wide (DeFiLlama) rather than its top CoinGecko pools. */
export const isProtocolWide = (d: DexSurvivalReport): boolean => d.usage24h?.protocolVolume24hUsd !== undefined;

/** Protocol-wide 24 h fees (DeFiLlama); null when unmeasured. */
export const dexFees24h = (d: DexSurvivalReport): number | null => d.usage24h?.protocolFees24hUsd ?? null;

/** Effective fee rate in percent: protocol 24 h fees ÷ protocol 24 h volume. Null when either is unmeasured. */
export function dexFeeRate(d: DexSurvivalReport): number | null {
  const u = d.usage24h;
  if (!u) return null;
  if (u.effectiveFeeRatePct !== undefined) return u.effectiveFeeRatePct;
  return u.protocolFees24hUsd !== undefined && u.protocolVolume24hUsd ? (u.protocolFees24hUsd / u.protocolVolume24hUsd) * 100 : null;
}

/** Ranked by 24 h volume (protocol-wide first, else top pools); ties fall back to Day-30 survival. */
export function rankByVolume(lab: ExtinctionLabData): DexSurvivalReport[] {
  return [...lab.dexes].sort((a, b) => dexVolume24h(b) - dexVolume24h(a) || b.day30RatePct - a.day30RatePct);
}

/** '$95M', '$3.0B', '$743M'; `small` decimals below 10 of a unit ('$1.19M' with 2, '$2.7M' with 1). */
export function fmtUsdShort(n: number, small = 1): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const [div, suf] = abs >= 1e12 ? [1e12, 'T'] : abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : abs >= 1e3 ? [1e3, 'K'] : [1, ''];
  const v = abs / div;
  return `${n < 0 ? '−' : ''}$${v.toFixed(v < 10 ? small : 0)}${suf}`;
}

/** An effective fee rate: '1.25%', '0.08%'. */
export const fmtFeeRate = (pct: number): string => (Number.isFinite(pct) ? `${pct > 0 && pct < 0.01 ? Number(pct.toPrecision(2)) : pct.toFixed(2)}%` : '—');

/** '7×', '3.8×', '16×': a whole multiple never carries a trailing '.0'. */
export function fmtTimes(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const r = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)}×`;
}

/** 'A', 'A & B', 'A, B & C'. */
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} & ${xs[xs.length - 1]}`);

const PUMP_IDS: readonly DexId[] = ['pump-fun', 'pumpswap'];

/** Protocol-wide totals across the five venues, and the Pump.fun + PumpSwap fee engine against the rest. */
export interface DexEconomics {
  totalVolume24hUsd: number;
  /** True when every venue's volume is protocol-wide. */
  protocolWide: boolean;
  /** Null unless every venue's fees are measured. */
  totalFees24hUsd: number | null;
  pump: DexSurvivalReport[];
  /** The other venues, highest volume first. */
  others: DexSurvivalReport[];
  pumpVolume24hUsd: number;
  otherVolume24hUsd: number;
  pumpFees24hUsd: number | null;
  pumpFees30dUsd: number | null;
  otherFees24hUsd: number | null;
  /** Pump.fun + PumpSwap's share of all five venues' 24 h fees. */
  pumpFeeSharePct: number | null;
  /** The venue with the lowest effective fee rate. */
  cheapest: { d: DexSurvivalReport; rate: number } | null;
}

export function dexEconomics(lab: ExtinctionLabData): DexEconomics {
  const sum = (ds: DexSurvivalReport[], f: (d: DexSurvivalReport) => number) => ds.reduce((s, d) => s + f(d), 0);
  const feesOf = (ds: DexSurvivalReport[]) => (ds.length > 0 && ds.every((d) => dexFees24h(d) !== null) ? sum(ds, (d) => dexFees24h(d) ?? 0) : null);
  const pump = PUMP_IDS.map((id) => lab.dexes.find((d) => d.dexId === id)).filter((d): d is DexSurvivalReport => !!d);
  const both = pump.length === PUMP_IDS.length;
  const others = rankByVolume(lab).filter((d) => !PUMP_IDS.includes(d.dexId));
  const totalFees24hUsd = feesOf(lab.dexes);
  const pumpFees24hUsd = both ? feesOf(pump) : null;
  const month30 = both && pump.every((d) => d.usage24h?.protocolFees30dUsd !== undefined) ? sum(pump, (d) => d.usage24h?.protocolFees30dUsd ?? 0) : null;
  let cheapest: DexEconomics['cheapest'] = null;
  for (const d of lab.dexes) {
    const rate = dexFeeRate(d);
    if (rate !== null && rate > 0 && (!cheapest || rate < cheapest.rate)) cheapest = { d, rate };
  }
  return {
    totalVolume24hUsd: sum(lab.dexes, dexVolume24h),
    protocolWide: lab.dexes.length > 0 && lab.dexes.every(isProtocolWide),
    totalFees24hUsd,
    pump,
    others,
    pumpVolume24hUsd: sum(pump, dexVolume24h),
    otherVolume24hUsd: sum(others, dexVolume24h),
    pumpFees24hUsd,
    pumpFees30dUsd: lab.graduationBridge?.combinedFees30dUsd ?? month30,
    otherFees24hUsd: feesOf(others),
    pumpFeeSharePct: totalFees24hUsd && pumpFees24hUsd !== null ? (pumpFees24hUsd / totalFees24hUsd) * 100 : null,
    cheapest,
  };
}

/** 'Pump.fun + PumpSwap', from the live names. */
export const pumpPairName = (e: DexEconomics): string => e.pump.map((d) => d.name).join(' + ');

/**
 * The Token Launchpads world's one-breath finding, from protocol-wide fees and volume only: the
 * Pump.fun + PumpSwap fee engine against the other venues. Falls back to total volume.
 */
export function economicsHeadline(lab: ExtinctionLabData): string {
  // The server's one 30-day sentence is the finding everywhere (world, board, brief and CSV agree).
  if (lab.economicsHeadline) return lab.economicsHeadline;
  const e = dexEconomics(lab);
  if (e.pumpFees24hUsd && e.otherFees24hUsd && e.others.length && e.otherVolume24hUsd > 0 && e.protocolWide) {
    const month = e.pumpFees30dUsd ? ` (${fmtUsdShort(e.pumpFees30dUsd)} over 30 days)` : '';
    const ratio = e.pumpVolume24hUsd / e.otherVolume24hUsd;
    const vol = ratio < 1 ? `on ${Math.round(ratio * 100)}% of their volume` : `on ${fmtTimes(ratio)} their volume`;
    return `${pumpPairName(e)} earn ${fmtUsdShort(e.pumpFees24hUsd)}/day in fees${month}: ${fmtTimes(e.pumpFees24hUsd / e.otherFees24hUsd)} ${listOf(e.others.map((d) => d.name))} combined, ${vol}.`;
  }
  if (e.totalVolume24hUsd > 0) return `Solana's ${lab.dexes.length} tracked DEXs traded ${fmtUsdShort(e.totalVolume24hUsd)} in 24h${e.protocolWide ? '' : ' across their top pools'}.`;
  return lab.headlineFinding;
}

/** Volume / TVL per day: the server's two-decimal ratio, or computed for labs built before it shipped. */
export function turnover(u: DexUsage24h): number {
  if (u.volumeToTvlRatio !== undefined) return u.volumeToTvlRatio;
  return u.tvlUsd > 0 ? u.volume24hUsd / u.tvlUsd : 0;
}

/** '21.3×' (one decimal), '0.42×' below one. */
export const fmtTurnover = (x: number): string => (Number.isFinite(x) ? `${x < 1 ? x.toFixed(2) : x.toFixed(1)}×` : '—');

/** A floor in trader shorthand, never rounded up: 233,412 → '233K+', 18,905 → '18K+', 2.15M → '2.1M+'. */
export function fmtFloorCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e6) return `${Math.floor(n / 1e5) / 10}M+`;
  if (n >= 1e3) return `${Math.floor(n / 1e3)}K+`;
  return Math.round(n).toLocaleString('en-US');
}

/** '21,277×': how many times the TradFi market is larger, whole and exact. */
export const fmtRunway = (n: number): string => (Number.isFinite(n) ? `${Math.round(n).toLocaleString('en-US')}×` : '—');

/**
 * One DEX board's conclusion, from protocol-wide volume and fees only (DeFiLlama): the volume leader's
 * thin take rate, the cheapest venue, or any other venue's take rate against the cheapest.
 */
export function dexConclusion(d: DexSurvivalReport, lab: ExtinctionLabData): string {
  const u = d.usage24h;
  if (!u) return `${d.name}: live 24h volume and fees are unavailable right now.`;
  const fees = dexFees24h(d);
  const rate = dexFeeRate(d);
  if (fees === null || rate === null || !isProtocolWide(d)) {
    return `${d.name} traded ${fmtUsdShort(u.volume24hUsd)} across its top ${u.sampledTopPools} pools in 24h (${fmtCount(u.swaps24h)} swaps, ${Math.round(u.buySharePct)}% buys).`;
  }
  const measured = rankByVolume(lab).filter((x) => isProtocolWide(x) && dexFeeRate(x) !== null);
  const rates = measured.map((x) => dexFeeRate(x) ?? 0).sort((a, b) => a - b);
  const median = rates[Math.floor((rates.length - 1) / 2)] ?? rate;
  const { cheapest } = dexEconomics(lab);
  const vol = fmtUsdShort(dexVolume24h(d));
  const fee = fmtUsdShort(fees, 2);
  const vol30 = u.protocolVolume30dUsd !== undefined ? ` (${fmtUsdShort(u.protocolVolume30dUsd)}/30d)` : '';
  if (measured[0] === d && measured.length > 1 && rate <= median) {
    return `${d.name} leads these ${measured.length} Solana DEXs in 24h volume (${vol}), yet charges just ${fmtFeeRate(rate)} (${fee}/day in fees).`;
  }
  if (cheapest?.d === d) return `${d.name} charges the lowest effective fee rate of the ${measured.length}, ${fmtFeeRate(rate)}: ${vol} in 24h volume${vol30} earned ${fee}/day in fees.`;
  const m = cheapest ? rate / cheapest.rate : 0;
  const cmp = cheapest && m >= 1.5 ? `, ${fmtTimes(m)} ${cheapest.d.name}'s take rate` : '';
  return `${d.name} drives ${vol} in 24h volume${vol30} and earns ${fee}/day in fees at a ${fmtFeeRate(rate)} effective fee rate${cmp}.`;
}

/**
 * A DEX board's one-line conclusion (protocol-wide DeFiLlama numbers only), measured against the volume
 * leader: "Pump.fun prints $1.19M/day in fees (1.25% take rate) — 8× Orca's fees on half the volume."
 * Falls back to `dexConclusion` when fees or protocol volume are unmeasured.
 */
export function dexBoardLine(d: DexSurvivalReport, lab: ExtinctionLabData): string {
  const fees = dexFees24h(d);
  const rate = dexFeeRate(d);
  if (fees === null || rate === null || !isProtocolWide(d)) return dexConclusion(d, lab);
  const measured = rankByVolume(lab).filter((x) => isProtocolWide(x) && dexFees24h(x) !== null);
  const leader = measured[0];
  const fee = fmtUsdShort(fees, 2);
  const vol = fmtUsdShort(dexVolume24h(d));
  if (!leader || leader === d) {
    return `${d.name} leads ${measured.length} Solana DEXs with ${vol} in 24h volume at a ${fmtFeeRate(rate)} take rate.`;
  }
  const leadFees = dexFees24h(leader) ?? 0;
  const feeX = leadFees > 0 ? fees / leadFees : 0;
  const volShare = dexVolume24h(leader) > 0 ? dexVolume24h(d) / dexVolume24h(leader) : 0;
  if (feeX >= 1.5) {
    const onVol = volShare >= 0.45 && volShare <= 0.55 ? 'half the volume' : `${Math.round(volShare * 100)}% of the volume`;
    return `${d.name} prints ${fee}/day in fees (${fmtFeeRate(rate)} take rate) — ${fmtTimes(feeX)} ${leader.name}'s fees on ${onVol}.`;
  }
  return `${d.name} trades ${vol} in 24h and earns ${fee}/day in fees at a ${fmtFeeRate(rate)} take rate.`;
}

type SurvivalCheckpoint = SurvivalCohort & { ciLowPct?: number | null; ciHighPct?: number | null };

export function checkpoint(d: DexSurvivalReport, ageLabel: string): SurvivalCheckpoint | undefined {
  return d.checkpoints.find((c) => c.ageLabel === ageLabel);
}

/** '18 Oct – 1 Nov 2026' style launch window. */
export function cohortWindow(lab: ExtinctionLabData): string {
  return `${fmtDateStr(lab.cohortLaunchedFrom)} – ${fmtDateStr(lab.cohortLaunchedTo)}`;
}

/** A survival rate as a whole percent (rates are percent already, with one decimal). */
export const pct0 = (n: number): string => (Number.isFinite(n) ? `${Math.round(n)}%` : '—');

/** '±12.2' margin in points. */
export const margin = (n: number): string => (Number.isFinite(n) ? `±${n.toFixed(1)}` : '');

/** Counts in trader shorthand: 950, 18.7K, 2.1M. */
export function fmtCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

/** A tokenized share of a TradFi market: 1.30%, 0.02%, 0.0047% (two significant figures below 0.01%). */
export function fmtShare(pct: number): string {
  if (!Number.isFinite(pct)) return '—';
  if (pct > 0 && pct < 0.01) return `${Number(pct.toPrecision(2))}%`;
  return `${pct.toFixed(2)}%`;
}

/** A label mid-sentence: 'Global above-ground gold' → 'global above-ground gold', but 'US M2' stays. */
export const inSentence = (label: string): string => (/^[A-Z][A-Z0-9]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));

/** How many times larger the TradFi market is: ×77, ×4,996. */
export const fmtMultiple = (n: number): string => (Number.isFinite(n) ? `×${Math.round(n).toLocaleString('en-US')}` : '—');

/** An hourly move rate: 0.92%/hr. */
export const fmtRate = (pct: number): string => (Number.isFinite(pct) ? `${pct.toFixed(2)}%/hr` : '—');

/** A signed move with a true minus: +2.1%, −0.54%. */
export function fmtSignedPct(pct: number, digits = 2): string {
  if (!Number.isFinite(pct)) return '—';
  const v = Math.abs(pct).toFixed(digits);
  return pct < 0 ? `−${v}%` : `+${v}%`;
}

/** 'Tue 1 Dec, 10:00–11:00 UTC' for an hour that ends at `iso`. */
export function fmtHourUtc(iso: string): string {
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) return '';
  const start = new Date(end - 3_600_000);
  const day = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hh = (d: Date) => `${String(d.getUTCHours()).padStart(2, '0')}:00`;
  return `${day}, ${hh(start)}–${hh(new Date(end))} UTC`;
}

/** The tokenized stock's 24 h change, read off its own hourly series (null when it is too short). */
export function change24hPct(a: OffHoursAsset): number | null {
  const pts = a.hourlyPoints;
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const target = last.ts - 24 * 3_600_000;
  let prev = pts[0];
  for (const p of pts) if (p.ts <= target) prev = p;
  if (prev.ts > target + 2 * 3_600_000 || prev.price <= 0) return null;
  return ((last.price - prev.price) / prev.price) * 100;
}

/**
 * Holder concentration in three honest bands: the top 10 wallets, ranks 11–50 (CoinGecko's 11–30 and
 * 31–50 buckets, which the server folds together) and everyone else. Null when CoinGecko has no split.
 */
export function holderBands(a: SolanaRwaAsset): { top10: number; next: number; rest: number } | null {
  if (a.top10Pct === null || a.restPct === null) return null;
  const top10 = Math.max(0, Math.min(100, a.top10Pct));
  const rest = Math.max(0, Math.min(100 - top10, a.restPct));
  return { top10, next: Math.max(0, 100 - top10 - rest), rest };
}

/** 'raydium-clmm' → 'Raydium CLMM'. */
export function dexLabel(id: string | null): string {
  if (!id) return '—';
  return id
    .split('-')
    .map((w) => (/^(clmm|amm|cpmm|dlmm|v\d)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/**
 * The Lab's one-breath finding, shared by the Hatchery headline and its PNG card. Each DEX's rate is of
 * its own cohort, so the sentence says "Meteora kept 63%" of its own launches, never "63% of 300".
 */
export function labHeadline(lab: ExtinctionLabData): string {
  const ranked = rankDexes(lab);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  if (!best || !worst || best === worst) return lab.headlineFinding;
  const per = new Set(ranked.map((d) => d.sampleSize)).size === 1 ? ` (${best.sampleSize} per DEX)` : '';
  return `Of ${lab.totalSampledPools} Solana launches${per}, ${best.name} kept ${pct0(best.day30RatePct)} of its launches trading at day 30. ${worst.name} kept ${pct0(worst.day30RatePct)}.`;
}

/**
 * First Cities' finding, worded like the server's `rwa.headlineFinding` (server/src/rwa.ts): the
 * closed-hours share of the clock beside the per-hour move in and out of session, never a "never close"
 * share of the move. One sentence on First Cities, /embed/rwa and the RWA PNG card.
 */
export function rwaHeadline(rwa: RwaBiomeData): string {
  const eq = rwa.tradfiScale.find((s) => s.id === 'equities');
  const lead = rwa.offHours[0];
  if (!lead) return rwa.headlineFinding;
  const rates =
    lead.offHoursAvgAbsMovePct > 0 && lead.nyseOpenAvgAbsMovePct > 0
      ? ` (${fmtRate(lead.offHoursAvgAbsMovePct)} off-hours vs ${fmtRate(lead.nyseOpenAvgAbsMovePct)} in session)`
      : '';
  const sleeps = `$${lead.symbol} kept trading through the ${Math.round(lead.offHoursTimeSharePct)}% of hours the NYSE was closed${rates}`;
  return eq ? `Tokenized stocks are ${fmtShare(eq.sharePct)} of US equities, and ${sleeps}.` : `${sleeps}.`;
}

/** The Solana RWA with the most onchain holders. */
export function topHolder(rwa: RwaBiomeData): SolanaRwaAsset | null {
  return [...rwa.solanaAssets].filter((a) => a.holdersCount !== null).sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0))[0] ?? null;
}

// --- Biome-1B: 30-day venue economics, one formatter per fact ---------------------------------------

export type DexWindow = '24h' | '7d' | '30d';

/** A venue's protocol-wide volume and fees over a window (DeFiLlama); null when unmeasured. */
export function dexWindow(d: DexSurvivalReport, w: DexWindow): { vol: number | null; fees: number | null } {
  const u = d.usage24h;
  if (!u) return { vol: null, fees: null };
  if (w === '24h') return { vol: u.protocolVolume24hUsd ?? null, fees: u.protocolFees24hUsd ?? null };
  if (w === '7d') return { vol: u.protocolVolume7dUsd ?? null, fees: u.protocolFees7dUsd ?? null };
  return { vol: u.protocolVolume30dUsd ?? null, fees: u.protocolFees30dUsd ?? null };
}

/** fees ÷ volume over the window, in percent. */
export function windowFeeRate(d: DexSurvivalReport, w: DexWindow): number | null {
  const { vol, fees } = dexWindow(d, w);
  return vol && fees !== null ? (fees / vol) * 100 : null;
}

/** The venue's share of the five venues' fees over the window, in percent. */
export function windowFeeShare(d: DexSurvivalReport, lab: ExtinctionLabData, w: DexWindow): number | null {
  const all = lab.dexes.map((x) => dexWindow(x, w).fees);
  const mine = dexWindow(d, w).fees;
  if (mine === null || all.some((f) => f === null)) return null;
  const total = all.reduce<number>((s, f) => s + (f ?? 0), 0);
  return total > 0 ? (mine / total) * 100 : null;
}

/** Ranked by 30-day protocol volume (stable, unlike a single day), falling back to 24 h volume. */
export function rankBy30d(lab: ExtinctionLabData): DexSurvivalReport[] {
  const v = (d: DexSurvivalReport) => d.usage24h?.protocolVolume30dUsd ?? dexVolume24h(d) * 30;
  return [...lab.dexes].sort((a, b) => v(b) - v(a) || b.day30RatePct - a.day30RatePct);
}

/** Axis money: '$0', '$1B', '$1.5B', '$200M' (no trailing '.0'). */
export function fmtUsdAxis(n: number): string {
  if (n === 0) return '$0';
  const s = fmtUsdShort(n, 1);
  return s.endsWith('.0') || /\.0[KMBT]$/.test(s) ? s.replace('.0', '') : s;
}

/** A signed change with a true minus; |Δ| under 0.05% is a neutral '0.0%' with no sign or color. */
export function fmtDelta(pct: number | null | undefined, digits = 1): { text: string; tone: 'up' | 'down' | null } {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return { text: '—', tone: null };
  if (Math.abs(pct) < 0.05) return { text: `${(0).toFixed(digits)}%`, tone: null };
  return { text: fmtSignedPct(pct, digits), tone: pct < 0 ? 'down' : 'up' };
}

/** A price at any magnitude: '$151.84', '$1.00', '$0.00000992'. */
export function fmtPrice(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${Number(n.toPrecision(3))}`;
}

/** Missing or zero volume reads '—', never '$0.00'. */
export const fmtVolume = (n: number | null | undefined): string => (n ? fmtUsdShort(n) : '—');

/** 'Tue 1 Dec 2026' for an epoch-ms day. */
export const fmtDay = (ts: number): string => new Date(ts).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Epoch ms of a 'YYYY-MM-DD' UTC day. */
export const dayTs = (date: string): number => Date.parse(`${date}T00:00:00Z`);

/** Analyst copy prints dates as '18 Oct 2026', never ISO. */
export const humanDates = (s: string): string => s.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (m) => fmtDateStr(m));

/** 'HH:MM UTC' of an ISO timestamp. */
export function fmtUtcTime(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC` : '';
}
