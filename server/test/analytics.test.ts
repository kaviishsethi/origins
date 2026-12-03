// Offline tests for the analytics core: chapter detection, field notes, fossils, personas and trade stories.
// No API key, no network: every number here is synthetic so the rules are tested, not CoinGecko.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeEraUsage,
  computeFieldNotes,
  computeRuleOverlays,
  detectEras,
  fmtCompactUsd,
  ERA_SLIDERS,
  ERA_THRESHOLDS,
  eraRuleText,
  FOSSIL,
  GENESIS_DATE,
  isFossilToken,
  TUNABLE_ERA_KEYS,
} from '../../shared/eras.ts';
import type { DailyPoint, DetectedEra, EcosystemCreature, EraThresholds } from '../../shared/types.ts';
import { PERSONAS, PERSONA_THRESHOLDS, scorePersonas } from '../../shared/personas.ts';
import type { WalletPersonaInputs } from '../../shared/personas.ts';
import { pickBestWorst, tradeStory, withSampleLabel } from '../src/wallet.ts';
import { SAMPLE_WALLETS } from '../src/samples.ts';
import type { WalletLife } from '../../shared/types.ts';

const DAY_MS = 86_400_000;

function daily(prices: number[], start = '2020-04-10', volume = 1_000): DailyPoint[] {
  const startTs = Date.parse(`${start}T00:00:00Z`);
  return prices.map((price, i) => {
    const ts = startTs + i * DAY_MS;
    return {
      date: new Date(ts).toISOString().slice(0, 10),
      ts,
      price,
      marketCap: price * 1_000_000,
      volume,
    };
  });
}

/** n prices moving geometrically from a to b (inclusive of b). */
const ramp = (a: number, b: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => a * (b / a) ** ((i + 1) / n));
const flat = (v: number, n: number): number[] => Array.from({ length: n }, () => v);

/**
 * A two-cycle history shaped like SOL's: birth, an explosive rise to a first peak, a 60-day crash and a
 * slide to the cycle low, a 30× recovery to a new all-time high, a long crest, then a slow winter with
 * no crash that stays under half the high for 300+ days.
 */
const TWO_CYCLES: number[] = [
  ...flat(1, 90), // first life
  ...ramp(1, 100, 200), // cambrian: 90-day return ≈ +700%; ends at the first peak (100)
  ...flat(96, 30), // crest
  ...ramp(96, 60, 20),
  ...ramp(60, 15, 40), // crash: 85% below the 60-day high
  ...ramp(15, 5, 100), // slide to the cycle low (5)
  ...ramp(5, 150, 400), // mammals: 30× to a new all-time high (150)
  ...flat(145, 200), // second crest
  ...ramp(145, 50, 250), // slow decline, never 70% in 60 days
  ...flat(50, 150), // the winter holds
];

const chapterIds = (eras: DetectedEra[]): string[] => eras.map((era) => era.id);

// --- detectEras: the forward-only chapters ---

test('detectEras: no data means no eras', () => {
  assert.deepEqual(detectEras([]), []);
});

test('detectEras: prepends the Hadean era when the first price comes after Genesis', () => {
  const eras = detectEras(daily(flat(1, 20)));
  assert.equal(eras[0].id, 'hadean');
  assert.equal(eras[0].startDate, GENESIS_DATE);
  assert.equal(eras[0].endDate, '2020-04-09'); // the day before the first price
  assert.equal(eras[0].startIndex, -1);
  assert.equal(eras[0].rule, 'No market data');
  assert.ok(eras.some((era) => era.id === 'first-life'), 'the first 90 days are First life');
});

test('detectEras: a two-cycle history reads as eight forward-only chapters, no name repeated', () => {
  const eras = detectEras(daily(TWO_CYCLES));
  assert.deepEqual(chapterIds(eras), [
    'hadean',
    'first-life',
    'cambrian',
    'giants',
    'asteroid',
    'mammals',
    'first-cities',
    'ice-age',
  ]);
  const names = eras.map((era) => era.earthEra);
  assert.equal(new Set(names).size, names.length, `repeated chapter names: ${names.join(', ')}`);

  // Contiguous, forward-only, and covering every day exactly once.
  const market = eras.slice(1);
  assert.equal(market[0].startIndex, 0);
  for (let i = 1; i < market.length; i++) assert.equal(market[i].startIndex, market[i - 1].endIndex + 1);
  assert.equal(market.at(-1)!.endIndex, TWO_CYCLES.length - 1);
  assert.deepEqual(
    eras.map((era) => era.phase),
    ['hadean', 'birth', 'rise', 'crest', 'decline', 'rise', 'crest', 'decline'],
  );
});

// --- Era usage: spot volume, market cap, turnover and ecosystem per chapter ---

/** TWO_CYCLES with volume tracking price (volume = price × $1M), so busy chapters are visibly busier. */
const usageDaily = (): DailyPoint[] => daily(TWO_CYCLES).map((d) => ({ ...d, volume: d.price * 1_000_000 }));
const mean = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

test('era usage: avg/peak volume, market cap shift and turnover come straight from the chapter days', () => {
  const points = usageDaily();
  const eras = detectEras(points);
  for (const era of eras.slice(1)) {
    const seg = points.slice(era.startIndex, era.endIndex + 1);
    const u = era.usage!;
    assert.equal(u.avgDailyVolumeUsd, Math.round(mean(seg.map((d) => d.volume))), era.id);
    const peak = seg.reduce((best, d) => (d.volume > best.volume ? d : best));
    assert.equal(u.peakDailyVolumeUsd, Math.round(peak.volume));
    assert.equal(u.peakVolumeDate, peak.date);
    assert.equal(u.startMarketCapUsd, Math.round(seg[0].marketCap));
    assert.equal(u.endMarketCapUsd, Math.round(seg.at(-1)!.marketCap));
    assert.equal(u.marketCapDeltaUsd, u.endMarketCapUsd - u.startMarketCapUsd);
    assert.equal(u.peakMarketCapUsd, Math.round(Math.max(...seg.map((d) => d.marketCap))));
    assert.equal(u.avgTurnoverPct, 100, 'volume = market cap every day here: 100% turnover');
    assert.ok(u.conclusion.length > 20 && u.conclusion.endsWith('.'), u.conclusion);
  }
  // The volume change compares with the previous trading chapter; the first one has none.
  const [, firstLife, cambrian, giants, asteroid] = eras;
  assert.equal(firstLife.usage!.volumeChangeVsPrevPct, null);
  assert.equal(
    cambrian.usage!.volumeChangeVsPrevPct,
    Math.round((cambrian.usage!.avgDailyVolumeUsd / firstLife.usage!.avgDailyVolumeUsd - 1) * 1000) / 10,
  );
  assert.ok(asteroid.usage!.volumeChangeVsPrevPct! < 0, 'volume contracts in the crash');
  assert.ok(asteroid.usage!.marketCapDeltaUsd < 0 && giants.usage!.peakMarketCapUsd > 0);
});

test('era usage: the Hadean is pre-market zeros with the launch-gap conclusion', () => {
  const [hadean, firstLife] = detectEras(usageDaily());
  assert.deepEqual(hadean.usage, {
    avgDailyVolumeUsd: 0,
    peakDailyVolumeUsd: 0,
    peakVolumeDate: '',
    volumeChangeVsPrevPct: null,
    startMarketCapUsd: 0,
    endMarketCapUsd: 0,
    peakMarketCapUsd: 0,
    marketCapDeltaUsd: 0,
    avgTurnoverPct: 0,
    tokensBorn: 0,
    tokensAliveToday: 0,
    conclusion: 'Solana mainnet launched 16 Mar 2020 — 25 days before the first tracked exchange market on 10 Apr 2020.',
  });
  // First life is the first trading chapter, so it is never compared with the Hadean.
  assert.equal(firstLife.usage!.volumeChangeVsPrevPct, null);
  assert.match(firstLife.usage!.conclusion, /^SOL's first \d+ days averaged just \$1\.0M\/day in spot trading, taking market cap from \$1\.0M to /);
});

test('era usage: conclusions are sharp, data-backed sentences for every chapter', () => {
  const eras = detectEras(usageDaily());
  const by = new Map(eras.map((e) => [e.id, e.usage!.conclusion]));
  assert.match(by.get('cambrian')!, /^SOL rose [\d,]+% as daily spot volume grew to [\d.]+× the previous chapter's \(\$[\d.]+M\/day\), adding \$[\d.]+[MB] in market cap\.$/);
  assert.match(by.get('giants')!, /^SOL crested at a \$[\d,.]+ cycle peak on \$[\d.]+M\/day of spot volume, up [\d,]+% on the chapter before, with market cap peaking at \$[\d.]+M\.$/);
  assert.match(by.get('asteroid')!, /^SOL dropped 95% — and daily trading volume contracted \d+%, erasing \$[\d.]+M in market cap as speculative activity dried up\.$/);
  assert.match(by.get('mammals')!, /^SOL recovered 30× from its low as daily spot volume /);
  assert.match(by.get('first-cities')!, /^SOL crested at a \$[\d,.]+ all-time high on /);
  assert.match(by.get('ice-age')!, /^Price sits below half its peak daily close, yet Solana still averages \$[\d.]+M\/day in spot volume — [\d.]+× higher than the 2020 launch year\.$/);
  // Volume that rises into a crash is never described as drying up.
  const busyCrash = usageDaily().map((d, i) => (i >= 340 && i < 400 ? { ...d, volume: 1e12 } : d));
  const asteroid = detectEras(busyCrash).find((e) => e.id === 'asteroid')!;
  assert.ok(asteroid.usage!.volumeChangeVsPrevPct! > 0);
  assert.doesNotMatch(asteroid.usage!.conclusion, /contracted|dried up/);
  assert.match(asteroid.usage!.conclusion, /even as daily trading volume/);
});

test('era usage: DeFi TVL and onchain DEX volume per chapter, only over the days DeFiLlama covers', () => {
  const plain = usageDaily();
  const eras = detectEras(plain);
  const by = (id: string) => eras.find((e) => e.id === id)!;
  const asteroid = by('asteroid');
  const cities = by('first-cities');
  const ice = by('ice-age');
  // TVL tracks price × $10M from the giants chapter on; DEX volume from the asteroid on, with one record day
  // two days before First Cities starts (its run-up, like $TRUMP on the eve of SOL's all-time high).
  const tvlFrom = by('giants').startIndex;
  const dexFrom = asteroid.startIndex;
  const recordIndex = cities.startIndex - 2;
  const points = plain.map((d, i) => ({
    ...d,
    ...(i >= tvlFrom ? { tvlUsd: d.price * 10_000_000 } : {}),
    ...(i >= dexFrom ? { dexVolumeUsd: i === recordIndex ? 9e12 : d.price * 2_000_000 } : {}),
  }));
  const usage = computeEraUsage(points, eras);
  const u = (era: DetectedEra) => usage[eras.indexOf(era)];

  for (const era of [asteroid, cities, ice]) {
    const seg = points.slice(era.startIndex, era.endIndex + 1);
    const m = u(era);
    assert.equal(m.avgDefiTvlUsd, Math.round(mean(seg.map((d) => d.tvlUsd!))), era.id);
    const peak = seg.reduce((best, d) => (d.tvlUsd! > best.tvlUsd! ? d : best));
    assert.equal(m.peakDefiTvlUsd, Math.round(peak.tvlUsd!));
    assert.equal(m.peakDefiTvlDate, peak.date);
    assert.equal(m.startDefiTvlUsd, Math.round(seg[0].tvlUsd!));
    assert.equal(m.endDefiTvlUsd, Math.round(seg.at(-1)!.tvlUsd!));
    assert.equal(m.avgDailyDexVolumeUsd, Math.round(mean(seg.map((d) => d.dexVolumeUsd!))));
  }
  // Partial coverage averages only the covered days; uncovered chapters carry no DeFi fields at all.
  const cambrian = u(by('cambrian'));
  assert.equal(cambrian.avgDefiTvlUsd, undefined);
  assert.equal(cambrian.avgDailyDexVolumeUsd, undefined);
  assert.equal(u(by('giants')).avgDailyDexVolumeUsd, undefined);
  assert.equal(u(by('mammals')).peakDailyDexVolumeUsd, 9e12);
  assert.equal(u(by('mammals')).peakDailyDexVolumeDate, points[recordIndex].date);

  // Asteroid: TVL falls from the giants' peak to the chapter's last day, like price and market cap.
  const tvlPeak = Math.max(...points.slice(tvlFrom, asteroid.endIndex + 1).map((d) => d.tvlUsd!));
  const tvlEnd = points[asteroid.endIndex].tvlUsd!;
  assert.ok(
    u(asteroid).conclusion.endsWith(
      ` Solana DeFi TVL collapsed ${Math.round((1 - tvlEnd / tvlPeak) * 100)}%, from ${fmtCompactUsd(tvlPeak)} to ${fmtCompactUsd(tvlEnd)}.`,
    ),
    u(asteroid).conclusion,
  );
  // First Cities claims the series record from its run-up; Ice age reports today's TVL and DEX volume.
  assert.match(u(cities).conclusion, /all-time high .* Onchain DEX volume hit Solana's record \$9\.0T on \d+ \w{3} 20\d\d\.$/);
  assert.ok(
    u(ice).conclusion.endsWith(
      ` DeFi TVL stands at ${fmtCompactUsd(u(ice).endDefiTvlUsd!)} and onchain DEX volume averages ${fmtCompactUsd(u(ice).avgDailyDexVolumeUsd!)}/day.`,
    ),
    u(ice).conclusion,
  );
  // A record outside a crest's run-up is not claimed: the chapter quotes its own peak instead.
  const farRecord = points.map((d, i) => (i === recordIndex ? { ...d, dexVolumeUsd: d.price * 2_000_000 } : i === dexFrom ? { ...d, dexVolumeUsd: 9e12 } : d));
  const far = computeEraUsage(farRecord, eras)[eras.indexOf(cities)];
  assert.match(far.conclusion, /Onchain DEX volume peaked at \$[\d.]+[KMB] on /);
  assert.doesNotMatch(far.conclusion, /record/);
  // Without DeFiLlama every conclusion is exactly the spot-only sentence.
  assert.deepEqual(
    computeEraUsage(plain, eras).map((x) => x.conclusion),
    eras.map((e) => e.usage!.conclusion),
  );
});

test('era usage: ecosystem tokens born in a chapter, and how many still trade', () => {
  const points = usageDaily();
  const cambrian = detectEras(points).find((e) => e.id === 'cambrian')!;
  const token = (id: string, bornDate: string, isFossil: boolean) => ({ id, bornDate, isFossil }) as unknown as EcosystemCreature;
  const creatures = [
    token('a', cambrian.startDate, false),
    token('b', cambrian.endDate, true),
    token('c', cambrian.endDate, false),
    token('d', '2019-01-01', false),
  ];
  const usage = detectEras(points, undefined, creatures).find((e) => e.id === 'cambrian')!.usage!;
  assert.equal(usage.tokensBorn, 3);
  assert.equal(usage.tokensAliveToday, 2);
});

test('era usage: zero early market caps are skipped, never divided by', () => {
  const points = daily(flat(1, 100)).map((d, i) => ({ ...d, marketCap: i < 5 ? 0 : 2_000_000, volume: 500_000 }));
  const eras = detectEras(points);
  const u = computeEraUsage(points, eras).find((_, i) => eras[i].id === 'first-life')!;
  assert.equal(u.startMarketCapUsd, 2_000_000);
  assert.equal(u.avgTurnoverPct, 25);
  assert.equal(u.marketCapDeltaUsd, 0);
  assert.deepEqual(computeEraUsage([], []), []);
  assert.equal(fmtCompactUsd(3_456_000_000), '$3.5B');
  assert.equal(fmtCompactUsd(45_600_000), '$46M');
  assert.equal(fmtCompactUsd(950), '$950');
});

test('detectEras: chapters are cut at the cycle peaks and the cycle low', () => {
  const eras = detectEras(daily(TWO_CYCLES));
  const byId = new Map(eras.map((era) => [era.id, era]));
  assert.equal(TWO_CYCLES[byId.get('giants')!.startIndex], 100, 'the crest starts on the first peak');
  assert.equal(TWO_CYCLES[byId.get('asteroid')!.endIndex], 5, 'the asteroid ends on the cycle low');
  assert.equal(TWO_CYCLES[byId.get('first-cities')!.startIndex], 150, 'the second crest starts on the new high');
  assert.equal(byId.get('ice-age')!.endIndex, TWO_CYCLES.length - 1, 'the ice age runs to today');
});

test('detectEras: key moments sit inside their chapter and quote one all-time high', () => {
  const points = daily(TWO_CYCLES);
  const peak = TWO_CYCLES.indexOf(Math.max(...TWO_CYCLES));
  const eras = detectEras(points, undefined, undefined, { ath: { price: 160, date: points[peak].date } });
  const moments = eras.flatMap((era) => era.keyMoments.map((m) => ({ ...m, chapter: era })));
  for (const m of moments) {
    assert.equal(m.eraId, m.chapter.id);
    assert.ok(m.date >= m.chapter.startDate && m.date <= m.chapter.endDate, `${m.kind} outside ${m.chapter.id}`);
  }
  const kinds = moments.map((m) => m.kind);
  assert.deepEqual(kinds, ['first-price', 'atl', 'summit', 'impact', 'summit', 'today']);

  const impact = moments.find((m) => m.kind === 'impact')!;
  assert.equal(impact.eraId, 'asteroid');
  assert.ok(impact.dropPct! >= 70);
  const [cycle1, ath] = moments.filter((m) => m.kind === 'summit');
  assert.equal(cycle1.label, 'Cycle 1 peak');
  assert.equal(ath.label, 'All-time high');
  assert.equal(ath.price, 160, 'the official intraday ATH is the one quoted');
  assert.match(ath.detail, /intraday high/);
  assert.equal(eras.find((era) => era.id === 'first-cities')!.fieldNotes.heroStat.value, '$160.00');
});

test('detectEras: hero stats tell each chapter its own story, never a confusing return', () => {
  const eras = detectEras(daily(TWO_CYCLES));
  const hero = Object.fromEntries(eras.map((era) => [era.id, era.fieldNotes.heroStat]));
  assert.equal(hero.giants.value, '$100.00');
  assert.equal(hero.giants.label, 'cycle peak');
  assert.match(hero.asteroid.value, /^−\d+\.\d%$/);
  assert.match(hero.cambrian.value, /^\+[\d,]+%$/);
  assert.equal(hero.mammals.value, '30×');
  assert.match(hero['ice-age'].label, /days below 50% of the high/);
  assert.equal(hero['first-life'].label, 'all-time low');
});

test('detectEras: every rule and trigger reason come from one table and agree', () => {
  const variants: Array<Partial<EraThresholds>> = [{}, { iceAgeBelowHigh: 0.4, asteroidWindowDays: 45 }];
  for (const thresholds of variants) {
    const cfg: EraThresholds = { ...ERA_THRESHOLDS, ...thresholds };
    const eras = detectEras(daily(TWO_CYCLES), thresholds);
    for (const era of eras) {
      assert.equal(era.rule, eraRuleText(era.id, thresholds), `${era.id}: rule text drifted from the table`);
      assert.doesNotMatch(era.rule, /rank|top-\d+/i, 'no rule may claim a rank check');
      const n = Number((era.triggerReason.match(/[\d,.]+/) ?? ['NaN'])[0].replace(/,/g, ''));
      switch (era.id) {
        case 'cambrian':
          assert.ok(Number(era.triggerReason.match(/\+([\d,]+)%/)![1].replace(/,/g, '')) >= cfg.cambrianReturn90d * 100, era.triggerReason);
          break;
        case 'asteroid':
          assert.ok(era.triggerReason.startsWith(`${cfg.asteroidWindowDays}-day drawdown`), era.triggerReason);
          assert.ok(Number(era.triggerReason.match(/([\d.]+)%/)![1]) >= cfg.asteroidDrawdown * 100, era.triggerReason);
          break;
        case 'ice-age':
          assert.ok(n >= cfg.iceAgeMinDays, era.triggerReason);
          assert.ok(era.triggerReason.includes(`${Math.round(cfg.iceAgeBelowHigh * 100)}%`), era.triggerReason);
          assert.ok(era.rule.includes(`${Math.round(cfg.iceAgeBelowHigh * 100)}%`), era.rule);
          break;
        case 'mammals':
          assert.ok(n >= cfg.mammalsMultipleFromLow, era.triggerReason);
          break;
        default:
          break;
      }
    }
  }
});

test('detectEras: every Show-the-rules slider really moves the chapters', () => {
  assert.deepEqual(
    [...TUNABLE_ERA_KEYS].sort(),
    ['asteroidDrawdown', 'asteroidWindowDays', 'cambrianReturn90d', 'iceAgeBelowHigh', 'iceAgeMinDays', 'minEraDays'],
  );
  assert.ok(ERA_SLIDERS.every((s) => s.min <= ERA_THRESHOLDS[s.key] && ERA_THRESHOLDS[s.key] <= s.max));

  const points = daily(TWO_CYCLES);
  const base = JSON.stringify(detectEras(points).map((e) => [e.id, e.startDate]));
  const moved: Array<[Partial<EraThresholds>, (eras: DetectedEra[]) => boolean]> = [
    // No crash this deep and too short a winter: the first crest holds to the cycle low, and says so.
    [
      { asteroidDrawdown: 0.9 },
      (e) =>
        !chapterIds(e).includes('asteroid') &&
        TWO_CYCLES[e.find((x) => x.id === 'giants')!.endIndex] === 5 &&
        /held to the cycle low/.test(e.find((x) => x.id === 'giants')!.triggerReason),
    ],
    // …with a shorter winter rule, both declines are ice ages, and the second is numbered, never repeated.
    [{ asteroidDrawdown: 0.9, iceAgeMinDays: 100 }, (e) => !chapterIds(e).includes('asteroid') && e.some((x) => x.earthEra === 'Ice age II')],
    [{ asteroidWindowDays: 14 }, (e) => !chapterIds(e).includes('asteroid')],
    // A winter shorter than the rule: the crest runs on to today.
    [{ iceAgeMinDays: 600 }, (e) => !chapterIds(e).includes('ice-age') && e.at(-1)!.id === 'first-cities'],
    [{ iceAgeBelowHigh: 0.3 }, (e) => JSON.stringify(e.map((x) => [x.id, x.startDate])) !== base],
    // No 90-day surge that big: the first rise stays part of First life.
    [{ cambrianReturn90d: 20 }, (e) => !chapterIds(e).includes('cambrian') && /no 90-day return/.test(e[1].triggerReason)],
    [{ minEraDays: 200 }, (e) => !chapterIds(e).includes('giants')],
  ];
  for (const [thresholds, check] of moved) {
    const eras = detectEras(points, thresholds);
    assert.ok(check(eras), `${JSON.stringify(thresholds)} → ${chapterIds(eras).join(', ')}`);
    const names = eras.map((era) => era.earthEra);
    assert.equal(new Set(names).size, names.length, `repeated names at ${JSON.stringify(thresholds)}`);
  }

  // Birth is tunable too: zero birth days removes the First life era.
  const flatPoints = daily(flat(1, 20));
  assert.ok(chapterIds(detectEras(flatPoints)).includes('first-life'));
  assert.ok(!chapterIds(detectEras(flatPoints, { birthDays: 0 })).includes('first-life'));
});

test('computeRuleOverlays: weather is one 0..1 signal per day, storms only at the top percentile', () => {
  const prices = TWO_CYCLES.map((p, i) => p * (1 + (i % 2 === 0 ? 0.01 : -0.01) * (i > 600 && i < 650 ? 8 : 1)));
  const points = daily(prices).map((d, i) => ({ ...d, volume: 1_000 + i * 10 }));
  const ov = computeRuleOverlays(points);
  assert.equal(ov.weather.length, points.length);
  for (const w of ov.weather) {
    assert.ok(w.storm >= 0 && w.storm <= 1);
    assert.ok(w.volumeNorm >= 0 && w.volumeNorm <= 1);
  }
  const stormy = ov.weather.filter((w) => w.storm === 1).length;
  assert.ok(stormy > 0 && stormy < points.length * 0.1, `storm days: ${stormy}`);
  assert.deepEqual(ov.cyclePeaks.map((i) => prices[i] > 140), [false, true]);
});

// --- computeFieldNotes ---

test('computeFieldNotes: return, peak, trough, drawdown, best and worst week', () => {
  const points = daily([10, 10, 10, 10, 10, 10, 10, 10, 20, 5], '2024-01-01', 1_000);
  const notes = computeFieldNotes(points, 0, points.length - 1, new Array(points.length).fill(0));

  assert.equal(notes.days, 10);
  assert.equal(notes.startPrice, 10);
  assert.equal(notes.endPrice, 5);
  assert.equal(notes.returnPct, -50);
  assert.equal(notes.peakPrice, 20);
  assert.equal(notes.peakDate, '2024-01-09');
  assert.equal(notes.troughPrice, 5);
  assert.equal(notes.troughDate, '2024-01-10');
  assert.equal(notes.maxDrawdownPct, 75); // 20 → 5 inside the era
  assert.equal(notes.bestWeekPct, 100); // day 8 vs day 0
  assert.equal(notes.bestWeekDate, '2024-01-09');
  assert.equal(notes.worstWeekPct, -50); // day 9 vs day 1
  assert.equal(notes.worstWeekDate, '2024-01-10');
  assert.equal(notes.avgDailyVolumeUsd, 1_000);
  assert.equal(notes.volatility30dAvg, 0);
});

test('computeFieldNotes: a single-day era has no week yet and zero return', () => {
  const points = daily([42], '2024-01-01', 500);
  const notes = computeFieldNotes(points, 0, 0, [0]);
  assert.equal(notes.days, 1);
  assert.equal(notes.returnPct, 0);
  assert.equal(notes.bestWeekPct, 0);
  assert.equal(notes.worstWeekPct, 0);
  assert.equal(notes.maxDrawdownPct, 0);
});

test('computeFieldNotes: aliveTokensShare only counts creatures born inside the era', () => {
  const points = daily([1, 2, 3], '2024-01-01');
  const creature = (id: string, bornDate: string, isFossil: boolean) => ({
    id,
    symbol: id.toUpperCase(),
    name: id,
    priceUsd: 1,
    marketCapUsd: 1,
    volume24hUsd: 1,
    priceChange24hPct: 0,
    athUsd: 1,
    athChangePct: -99,
    athDate: bornDate,
    category: 'meme' as const,
    creatureKind: 'shrew' as const,
    isFossil,
    bornDate,
  });
  const notes = computeFieldNotes(points, 0, 2, [0, 0, 0], [
    creature('alive-in', '2024-01-02', false),
    creature('dead-in', '2024-01-03', true),
    creature('outside', '2023-01-01', true),
  ]);
  assert.equal(notes.aliveTokensShare, 0.5);
});

// --- isFossilToken ---

test('isFossilToken: dead means illiquid, untraded-and-collapsed, or worthless', () => {
  // Liquidity under $1k, exactly $1k is alive.
  assert.equal(isFossilToken({ liquidityUsd: 999 }), true);
  assert.equal(isFossilToken({ liquidityUsd: 1_000 }), false);

  // 95% below the high is death only when nobody trades it any more.
  assert.equal(isFossilToken({ athChangePct: -95, volume24hUsd: 999 }), true);
  assert.equal(isFossilToken({ athChangePct: -95, volume24hUsd: 1_000 }), false);
  assert.equal(isFossilToken({ athChangePct: -94.9, volume24hUsd: 0 }), false);
  assert.equal(isFossilToken({ athChangePct: -FOSSIL.belowHigh * 100, volume24hUsd: FOSSIL.minVolume24hUsd - 1 }), true);
  assert.equal(isFossilToken({ athChangePct: -99 }), false, 'a drawdown alone is not death');

  // A zero price is worthless whatever the high was.
  assert.equal(isFossilToken({ priceUsd: 0 }), true);
  assert.equal(isFossilToken({ priceUsd: 0.0001 }), false);

  // Missing data is never a fossil: absence is not death.
  assert.equal(isFossilToken({}), false);
  assert.equal(isFossilToken({ athChangePct: null, volume24hUsd: null }), false);
  assert.equal(isFossilToken({ liquidityUsd: null }), false);
  assert.equal(isFossilToken({ priceUsd: null }), false);
});

test('isFossilToken: living high-cap, high-volume tokens are never fossils', () => {
  // Shapes of real living tokens that the old rule buried for being far below an early high.
  const pythLike = { athChangePct: -92, priceUsd: 0.06, volume24hUsd: 40_000_000 };
  const trumpLike = { athChangePct: -96, priceUsd: 3.1, volume24hUsd: 468_000_000 };
  const bonkLike = { athChangePct: -88, priceUsd: 0.00001, volume24hUsd: 90_000_000, liquidityUsd: 12_000_000 };
  const athGlitch = { athChangePct: -99.99, priceUsd: 180, volume24hUsd: 2_000_000 }; // a broken CoinGecko ATH
  for (const token of [pythLike, trumpLike, bonkLike, athGlitch]) assert.equal(isFossilToken(token), false, JSON.stringify(token));
});

// --- scorePersonas ---

const neutral: WalletPersonaInputs = {
  hatchDate: '2024-01-01',
  ancientBefore: '2021-11-07',
  survivedAsteroid: false,
  stillHoldsToday: true,
  fossilCount: 0,
  totalTokensBought: 10,
  hatchlingBuyShare: 0,
  memeTradeShare: 0,
  top100VolumeShare: 0,
  medianHoldDays: 1,
  neverSold: false,
  busiestMonthTrades: 10,
};

const scoreOf = (inputs: WalletPersonaInputs, id: string) =>
  scorePersonas(inputs).scores.find((score) => score.id === id)!.score;

test('scorePersonas: Ancient One is measured against the first Age of giants, never a fixed date', () => {
  const result = scorePersonas({ ...neutral, hatchDate: '2020-06-01' });
  assert.equal(result.primary.id, 'ancient-one');
  assert.equal(result.primary.score, 1);

  assert.equal(scoreOf({ ...neutral, hatchDate: '2024-06-01' }, 'ancient-one'), 0);
  const moved = scoreOf({ ...neutral, hatchDate: '2024-06-01', ancientBefore: '2025-01-01' }, 'ancient-one');
  assert.ok(moved > 0.5 && moved < 0.7, `expected ~0.59, got ${moved}`);
  // No detected Age of giants: nobody is ancient.
  assert.equal(scoreOf({ ...neutral, hatchDate: '2020-06-01', ancientBefore: undefined }, 'ancient-one'), 0);
});

test('scorePersonas: Survivor needs a survived asteroid, and never scores for a wallet that missed it', () => {
  assert.equal(scoreOf({ ...neutral, survivedAsteroid: true, stillHoldsToday: true }, 'survivor'), 1);
  assert.equal(scoreOf({ ...neutral, survivedAsteroid: true, stillHoldsToday: false }, 'survivor'), 0.6);
  assert.equal(scoreOf({ ...neutral, survivedAsteroid: false, stillHoldsToday: true }, 'survivor'), 0);
  assert.equal(scoreOf({ ...neutral, survivedAsteroid: false, stillHoldsToday: false }, 'survivor'), 0);

  const empty = scorePersonas({ ...neutral, stillHoldsToday: false, medianHoldDays: 0, busiestMonthTrades: 0 });
  assert.ok(empty.traits.every((trait) => trait.id !== 'survivor'));
});

test('scorePersonas: Fossil Collector is the share of bought tokens that died', () => {
  assert.equal(scoreOf({ ...neutral, fossilCount: 10, totalTokensBought: 10 }, 'fossil-collector'), 1);
  assert.equal(scoreOf({ ...neutral, fossilCount: 5, totalTokensBought: 10 }, 'fossil-collector'), 1);
  assert.equal(scoreOf({ ...neutral, fossilCount: 2, totalTokensBought: 10 }, 'fossil-collector'), 0.4);
  assert.equal(scoreOf({ ...neutral, fossilCount: 0, totalTokensBought: 0 }, 'fossil-collector'), 0);
});

test('scorePersonas: Mayfly needs real churn; a never-selling Shellback cannot be one', () => {
  const mayfly = { ...neutral, medianHoldDays: 12 / 24, busiestMonthTrades: 100, neverSold: false };
  assert.equal(scoreOf(mayfly, 'mayfly'), 1);
  assert.ok(scoreOf(mayfly, 'shellback') < 0.01, 'a 12-hour hold is not a shellback');

  const neverSold = { ...mayfly, neverSold: true };
  assert.equal(scoreOf(neverSold, 'mayfly'), 0);
  assert.equal(scoreOf(neverSold, 'shellback'), 1);
  assert.equal(scorePersonas(neverSold).primary.id, 'shellback');
});

test('scorePersonas: a weak secondary score never becomes a trait chip', () => {
  // Fossil Collector wins; Mayfly (~0.18) and Shellback (~0.019) are noise, not traits.
  const result = scorePersonas({ ...neutral, fossilCount: 10, medianHoldDays: 1.7, busiestMonthTrades: 30 });
  assert.equal(result.primary.id, 'fossil-collector');
  const shellback = result.scores.find((s) => s.id === 'shellback')!.score;
  assert.ok(shellback > 0 && shellback < 0.05);
  const persona = PERSONAS.find((persona) => persona.id === result.primary.id)!;
  assert.deepEqual(result.traits, [{ id: result.primary.id, name: result.primary.name, label: persona.trait }]);

  // A strong secondary does surface, and the chip labels stay distinct.
  const strong = scorePersonas({ ...neutral, fossilCount: 10, memeTradeShare: 0.6, medianHoldDays: 60 });
  assert.deepEqual(strong.traits.map((t) => t.id), ['fire-starter', 'shellback']);
  assert.ok(strong.traits.every((t) => strong.scores.find((s) => s.id === t.id)!.score >= PERSONA_THRESHOLDS.traitMinScore));
  assert.equal(new Set(strong.traits.map((t) => t.label)).size, strong.traits.length);
});

test('scorePersonas: returns all eight scores, ranked, plus up to two traits', () => {
  const result = scorePersonas(neutral);
  assert.equal(result.scores.length, 8);
  for (let i = 1; i < result.scores.length; i++) {
    assert.ok(result.scores[i - 1].score >= result.scores[i].score);
  }
  assert.ok(result.traits.length <= 2);
  const persona = PERSONAS.find((persona) => persona.id === result.primary.id)!;
  assert.deepEqual(result.traits, [{ id: result.primary.id, name: result.primary.name, label: persona.trait }]);
});

// --- Trade stories (matched price, never a transfer-inflated %) ---

test('tradeStory: ROI compares the prices paid and received, never PnL over a tiny buy', () => {
  // Bought $0.76 of a token, then sold $107 of it that mostly arrived by transfer, at a LOWER price.
  const transferFed = tradeStory({
    realizedPnlUsd: 106,
    avgBuyUsd: 0.00482,
    avgSellUsd: 0.004791,
    buyUsd: 0.76,
    buyTokenAmount: 158,
    sellTokenAmount: 22_300,
  });
  assert.ok(transferFed.roiPct < 0, `matched-price ROI must be negative, got ${transferFed.roiPct}`);
  assert.equal(transferFed.transferFed, true);

  const doubled = tradeStory({ realizedPnlUsd: 100, avgBuyUsd: 0.001, avgSellUsd: 0.002, buyUsd: 100, buyTokenAmount: 1e5, sellTokenAmount: 1e5 });
  assert.equal(doubled.roiPct, 100);
  assert.equal(doubled.transferFed, false);
});

test('pickBestWorst: a winner needs a real cost basis, a profit and a higher sell price', () => {
  const story = (over: Partial<Parameters<typeof pickBestWorst>[0][number]>) => ({
    symbol: 'X',
    name: 'X',
    address: 'x',
    pnlUsd: 0,
    roiPct: 0,
    avgBuyUsd: 1,
    avgSellUsd: 1,
    buyUsd: 100,
    transferFed: false,
    isDead: false,
    ...over,
  });
  // The inflated "+13,944%" shape: profit only because tokens arrived by transfer, sold below the buy.
  const inflated = story({ symbol: 'MEW', pnlUsd: 106, roiPct: -0.6, avgBuyUsd: 0.00482, avgSellUsd: 0.004791, buyUsd: 0.76, transferFed: true });
  const dust = story({ symbol: 'DUST', pnlUsd: 50, roiPct: 400, avgBuyUsd: 1, avgSellUsd: 5, buyUsd: 4 });
  assert.equal(pickBestWorst([inflated, dust]).best, null);

  const real = story({ symbol: 'WIN', pnlUsd: 80, roiPct: 80, avgBuyUsd: 1, avgSellUsd: 1.8 });
  const fed = story({ symbol: 'FED', pnlUsd: 500, roiPct: 100, avgBuyUsd: 1, avgSellUsd: 2, buyUsd: 10, transferFed: true });
  const { best } = pickBestWorst([inflated, real, fed]);
  assert.equal(best?.symbol, 'FED');
  assert.equal(best?.roiMode, 'usd', 'a transfer-fed win shows USD, not a %');
  assert.equal(pickBestWorst([real]).best?.roiMode, 'pct');
});

test('pickBestWorst: a one-cent loss is a scratch, not an asteroid', () => {
  const loss = (pnlUsd: number, roiPct: number) => ({
    symbol: 'L',
    name: 'L',
    address: 'l',
    pnlUsd,
    roiPct,
    avgBuyUsd: 1,
    avgSellUsd: 1 + roiPct / 100,
    buyUsd: 100,
    transferFed: false,
    isDead: false,
  });
  assert.equal(pickBestWorst([loss(-0.01, -0.3)]).worst?.isMinor, true);
  assert.equal(pickBestWorst([loss(-1.27, -11.6)]).worst?.isMinor, true);
  assert.equal(pickBestWorst([loss(-3_082, -43.3)]).worst?.isMinor, false);
});

test('ERA_THRESHOLDS: the shipped asteroid threshold matches the real SOL drawdowns', () => {
  // SOL's deepest 60-day drawdowns are ~74%, so 70% keeps the rule live without hardcoding dates.
  assert.equal(ERA_THRESHOLDS.asteroidDrawdown, 0.7);
  assert.equal(FOSSIL.belowHigh, 0.95);
  assert.equal(FOSSIL.minLiquidityUsd, 1_000);
  assert.equal(FOSSIL.minVolume24hUsd, 1_000);
});

test('withSampleLabel: a curated sample wallet carries its picker name; any other wallet stays unnamed', () => {
  for (const sample of SAMPLE_WALLETS) {
    assert.equal(withSampleLabel({ address: sample.address } as WalletLife).label, sample.label);
  }
  const stranger = { address: '11111111111111111111111111111111' } as WalletLife;
  assert.equal(withSampleLabel(stranger), stranger);
  assert.equal(withSampleLabel(stranger).label, undefined);
});
