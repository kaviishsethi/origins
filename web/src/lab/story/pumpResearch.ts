// Published research the Pump.fun descent is built on. Copied verbatim from the source, with its
// definitions, so the page can state exactly what was measured.

export interface LifespanBucket {
  id: string;
  /** e.g. 'Launch day'. */
  label: string;
  /** Last day (since creation) a token in this bucket traded; null for the open-ended 90+ bucket. */
  lastDay: number | null;
  tokens: number;
}

/**
 * CoinGecko Research, "The Average Lifespan of Pump.fun Memecoins Is Less Than a Day" (updated
 * 23 Jun 2026). Every token launched on Pump.fun from 14 Jan 2024 to 18 Jun 2026 that traded at
 * least once, bucketed by the calendar days between its creation and its last Pump.fun
 * bonding-curve trade (Dune query 7755022). Trades after graduation are not seen, so graduated
 * tokens' lifespans are a lower bound and the 90+ bucket is likely understated.
 */
export const PUMP_LIFESPAN = {
  source: 'CoinGecko Research',
  url: 'https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens',
  from: '2024-01-14',
  to: '2026-06-18',
  /** "given the low token graduation rates of ~1%" — the study's own estimate. */
  graduationRateApproxPct: 1,
  buckets: [
    { id: 'd0', label: 'Launch day', lastDay: 0, tokens: 12_825_175 },
    { id: 'd1', label: 'Day 1', lastDay: 1, tokens: 2_184_433 },
    { id: 'd3', label: 'Days 2–3', lastDay: 3, tokens: 770_249 },
    { id: 'd7', label: 'Days 4–7', lastDay: 7, tokens: 642_614 },
    { id: 'd14', label: 'Days 8–14', lastDay: 14, tokens: 460_697 },
    { id: 'd30', label: 'Days 15–30', lastDay: 30, tokens: 382_289 },
    { id: 'd60', label: 'Days 31–60', lastDay: 60, tokens: 337_931 },
    { id: 'd90', label: 'Days 61–90', lastDay: 90, tokens: 222_077 },
    { id: 'd90plus', label: 'Past day 90', lastDay: null, tokens: 850_180 },
  ] satisfies LifespanBucket[],
} as const;

export const PUMP_TOTAL = PUMP_LIFESPAN.buckets.reduce((s, b) => s + b.tokens, 0);
/** Days from the first to the last launch in the study, inclusive. */
export const PUMP_STUDY_DAYS = Math.round((Date.parse(PUMP_LIFESPAN.to) - Date.parse(PUMP_LIFESPAN.from)) / 86_400_000) + 1;
