import type { WorldData } from '../../../shared/types.ts';
import { DAY_MS, eraAt } from '../world/terrain.ts';
import { closeOn, WRAPPED_YEAR_DAYS, wrappedYearDaily, type WrappedDeck } from './wrappedDeck.ts';

export type JourneyEffect = 'none' | 'hatch' | 'summit' | 'impact' | 'squeeze' | 'alpenglow' | 'finale';
export type JourneySoundCue = 'card' | 'rare' | 'hatch' | 'summit' | 'impact' | 'alpenglow' | 'holo';

export interface JourneyStop {
  cardId: string;
  index: number;
  date: string;
  ts: number;
  frac: number;
  label: string;
  accent: string;
  geckoPose: 'walk' | 'hatch' | 'cheer' | 'startled';
  effect: JourneyEffect;
  soundCue: JourneySoundCue;
  eraId: string;
}

type Performance = Pick<JourneyStop, 'geckoPose' | 'effect' | 'soundCue'>;

const SUMMIT: Performance = { geckoPose: 'cheer', effect: 'summit', soundCue: 'summit' };
const IMPACT: Performance = { geckoPose: 'startled', effect: 'impact', soundCue: 'impact' };
const HATCH: Performance = { geckoPose: 'hatch', effect: 'hatch', soundCue: 'hatch' };

const PERFORMANCES: Readonly<Partial<Record<string, Performance>>> = {
  summit: SUMMIT,
  'dex-velocity': SUMMIT,
  'solana-one': SUMMIT,
  hallOfFame: SUMMIT,
  impact: IMPACT,
  spam: IMPACT,
  squeeze: { geckoPose: 'cheer', effect: 'squeeze', soundCue: 'rare' },
  'tokenized-equities': { geckoPose: 'cheer', effect: 'none', soundCue: 'rare' },
  'wall-street': { geckoPose: 'cheer', effect: 'none', soundCue: 'rare' },
  'slot-speed': { geckoPose: 'cheer', effect: 'alpenglow', soundCue: 'alpenglow' },
  alpenglow: { geckoPose: 'walk', effect: 'alpenglow', soundCue: 'alpenglow' },
  intro: HATCH,
  age: HATCH,
  finale: { geckoPose: 'cheer', effect: 'finale', soundCue: 'holo' },
};

const LABELS: Readonly<Partial<Record<string, string>>> = {
  summit: 'Summit', impact: 'Impact', 'dex-velocity': 'DEX Peak', squeeze: 'Squeeze',
  'stablecoin-rails': 'Stablecoins', 'tokenized-equities': 'SEC Stocks', 'public-treasuries': 'Treasuries',
  'slot-speed': '200ms Slots', podium: 'Ecosystem Winners', launchpads: 'Launchpads', 'wall-street': 'DTCC',
  alpenglow: 'Alpenglow', 'solana-one': 'Solana 1.0', finale: 'Finale', intro: 'First Swap', hatch: 'Hatch',
  age: 'Hatch', nonstop: 'Activity', stack: 'SOL Stack', rhythm: 'Peak Month', top: 'Top Token',
  day: 'Peak Day', homeDex: 'Home DEX', flows: 'Flows', clock: 'Solana Clock', spam: 'Spam Shield',
  hallOfFame: 'Best Trade',
};

const CLOSE_STOPS = new Set(['summit', 'impact', 'squeeze', 'age', 'day']);
const midnight = (date: string) => Date.parse(`${date}T00:00:00Z`);
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function buildJourneyStops(deck: WrappedDeck, world: WorldData): JourneyStop[] {
  const daily = wrappedYearDaily(world);
  const last = daily.at(-1);
  const end = midnight(last?.date ?? world.latestDate);
  const start = end - (WRAPPED_YEAR_DAYS - 1) * DAY_MS;
  const firstTs = daily[0]?.ts ?? start;
  const lastTs = last?.ts ?? end;

  return deck.cards.map((card, index) => {
    const date = card.focusDate ?? '';
    const monthOnly = /^\d{4}-\d{2}$/.test(date);
    const dated = midnight(monthOnly ? `${date}-15` : date);
    const hasDate = Number.isFinite(dated);
    const beforeWindow = hasDate && dated < start;
    const step = index / Math.max(1, deck.cards.length - 1);
    // DeFiLlama, news, and wallet activity already use calendar dates.
    const useClose = CLOSE_STOPS.has(card.id) || (card.id === 'dex-velocity' && !card.source.includes('DeFiLlama'));
    const focusTs = useClose && hasDate && !monthOnly && !beforeWindow ? closeOn(daily, date)?.ts ?? dated : dated;
    let ts = firstTs + Math.round(step * (lastTs - firstTs));
    if (hasDate) {
      if (beforeWindow) ts = firstTs;
      else if (card.id === 'finale' && dated >= end) ts = lastTs;
      else ts = Math.min(lastTs, Math.max(firstTs, focusTs));
    }
    const frac = beforeWindow ? 0 : lastTs > firstTs ? (ts - firstTs) / (lastTs - firstTs) : step;
    const name = LABELS[card.id] ?? 'Moment';
    const hatch = card.id === 'hatch' || card.id === 'age'
      || ('eyebrow' in card && typeof card.eyebrow === 'string' && /hatch/i.test(card.eyebrow));
    const dateFormat = monthOnly || beforeWindow ? monthYear : shortDate;
    const ageLabel = card.kicker?.startsWith('FIRST SEEN') ? 'First seen' : 'Hatched';
    const label = beforeWindow && hatch ? `${ageLabel} ${monthYear.format(dated)}`
      : hasDate ? `${dateFormat.format(dated)} · ${name}` : name;
    const performance = PERFORMANCES[card.id] ?? {
      geckoPose: 'walk', effect: 'none', soundCue: card.rarity === 'rare' ? 'rare' : 'card',
    };
    return {
      cardId: card.id,
      index,
      date: hasDate ? date : '',
      ts,
      frac,
      label,
      accent: card.palette?.[0] ?? '#f4b942',
      eraId: eraAt(ts, world.eras)?.id ?? 'giants',
      ...performance,
    };
  });
}
