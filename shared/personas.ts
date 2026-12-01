// Personas for the wallet's life (docs/VISION.md §3). Each rule scores 0 to 1: the strongest is the reveal at stop 09,
// the next two become trait chips. Thresholds are starting points, still an open question: tune them on real wallets.

export type PersonaId =
  | 'ancient-one'
  | 'survivor'
  | 'fossil-collector'
  | 'hatchling-hunter'
  | 'fire-starter'
  | 'grazer'
  | 'shellback'
  | 'mayfly';

export interface Persona {
  id: PersonaId;
  name: string;
  creature: string; // draft
  scoresHighWhen: string;
  shareLine: string;
}

export const PERSONA_THRESHOLDS = {
  ancientBefore: '2022-01-01',
  ftxWindow: { start: '2022-11-02', end: '2022-11-11' },
  fossilShareOfBought: 0.5,
  hatchlingShareOfBuys: 0.4,
  hatchlingWithinHours: 24,
  memeShareOfTrades: 0.6,
  top100ShareOfVolume: 0.7,
  shellbackMedianHoldDays: 90,
  mayflyMedianHoldHours: 24,
  mayflyBusiestMonthTrades: 100,
} as const;

export const PERSONAS: readonly Persona[] = [
  { id: 'ancient-one', name: 'Ancient One', creature: 'Coelacanth', scoresHighWhen: 'First transaction before 1 Jan 2022; earlier scores higher', shareLine: 'I was here before the giants.' },
  { id: 'survivor', name: 'Survivor', creature: 'Cockroach', scoresHighWhen: 'Held a non-stablecoin through 2–11 Nov 2022 (FTX) and still holds tokens today', shareLine: 'I survived the asteroid.' },
  { id: 'fossil-collector', name: 'Fossil Collector', creature: 'Archaeologist gecko', scoresHighWhen: 'At least 50% of tokens ever bought are now dead', shareLine: 'I dig.' },
  { id: 'hatchling-hunter', name: 'Hatchling Hunter', creature: 'Egg-thief raptor', scoresHighWhen: "At least 40% of buys within 24 hours of the token's pool launch", shareLine: 'I find them before they hatch.' },
  { id: 'fire-starter', name: 'Fire Starter', creature: 'Fire-breather', scoresHighWhen: '60% or more of trades in memecoin categories', shareLine: 'I live in the meme plains.' },
  { id: 'grazer', name: 'Grazer', creature: 'Herd sauropod', scoresHighWhen: '70% or more of trade volume in top-100 coins', shareLine: 'Slow, steady, still standing.' },
  { id: 'shellback', name: 'Shellback', creature: 'Tortoise', scoresHighWhen: 'Median hold over 90 days, or holds without ever selling', shareLine: 'Diamond shell.' },
  { id: 'mayfly', name: 'Mayfly', creature: 'Mayfly', scoresHighWhen: 'Median hold under 24 hours, with 100+ trades in the busiest month', shareLine: 'I live fast.' },
];
