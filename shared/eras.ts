// Era rules: the analytics core. Each era is detected from data, never hand-picked (docs/VISION.md §3).
// Thresholds are starting points; tune them here and nowhere else, since show-the-rules draws these exact values.

export type EraId =
  | 'hadean'
  | 'first-life'
  | 'cambrian'
  | 'devonian'
  | 'giants'
  | 'asteroid'
  | 'mammals'
  | 'summit'
  | 'ice-age';

export interface EraRule {
  id: EraId;
  earthEra: string;
  regime: string;
  rule: string;
}

export const ERA_THRESHOLDS = {
  birthDays: 90,
  cambrianReturn90d: 5.0, // +500%
  devonianVolPercentile: 0.95, // 30-day realised volatility in the top 5%
  volWindowDays: 30,
  giantsMaxRank: 10,
  giantsNearHigh: 0.9, // within 10% of the high
  asteroidDrawdown: 0.8,
  asteroidWindowDays: 60,
  mammalsMultipleFromLow: 3,
  iceAgeBelowHigh: 0.5,
  iceAgeMinDays: 180,
} as const;

const t = ERA_THRESHOLDS;

export const ERA_RULES: readonly EraRule[] = [
  { id: 'hadean', earthEra: 'Hadean', regime: 'Before the first price', rule: 'No market data' },
  { id: 'first-life', earthEra: 'First life', regime: 'Birth', rule: `First ${t.birthDays} days of trading` },
  { id: 'cambrian', earthEra: 'Cambrian', regime: 'Explosive growth', rule: `90-day return over +${t.cambrianReturn90d * 100}%` },
  { id: 'devonian', earthEra: 'Devonian storms', regime: 'Volatility shock', rule: `${t.volWindowDays}-day realised volatility in the top ${Math.round((1 - t.devonianVolPercentile) * 100)}%` },
  { id: 'giants', earthEra: 'Age of giants', regime: 'Peak dominance', rule: `Top-${t.giantsMaxRank} market cap rank and near its high` },
  { id: 'asteroid', earthEra: 'Asteroid', regime: 'Crash', rule: `Drawdown over ${t.asteroidDrawdown * 100}% within ${t.asteroidWindowDays} days` },
  { id: 'mammals', earthEra: 'Mammals', regime: 'Recovery', rule: `Up ${t.mammalsMultipleFromLow}× from a cycle low` },
  { id: 'summit', earthEra: 'Summit', regime: 'New all-time high', rule: 'Price above the previous all-time high' },
  { id: 'ice-age', earthEra: 'Ice age', regime: 'Long drawdown', rule: `More than ${t.iceAgeMinDays} days below ${t.iceAgeBelowHigh * 100}% of the all-time high` },
];

// A fossil is a dead token (docs/VISION.md §3, "Every visual is a metric").
export const FOSSIL = { belowHigh: 0.95, minLiquidityUsd: 1_000 } as const;
