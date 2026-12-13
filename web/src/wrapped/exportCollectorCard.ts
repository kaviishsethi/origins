import { ART, type ArtKey } from '../art/registry.ts';
import { INK } from '../world/palettes.ts';
import { buildPriceSampler, computeLogBounds } from '../world/terrain.ts';
import type { WorldData } from '../../../shared/types.ts';
import { embeddedOutfitCss } from '../wallet/exportCard.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';
import { PALETTES, WRAPPED_YEAR_DAYS, wrappedYearDaily, type CardAccent, type CardPalette, type WrappedCard, type WrappedChart, type WrappedDeck, type WrappedHoloTier } from './wrappedDeck.ts';
import { buildJourneyStops } from './wrappedJourney.ts';

export type CardExportFormat = '4:5' | '9:16' | '1:1' | '16:9';
export type CollectorFormat = CardExportFormat;
export type CollectorStyle = 'holo' | 'strata' | 'specimen';

export interface CollectorPrivacy {
  hideAmounts: boolean;
  hideAddress: boolean;
}

export interface CollectorExportOptions {
  format?: CardExportFormat;
  style?: CollectorStyle;
  palette?: CardPalette;
  privacy?: CollectorPrivacy;
  card?: WrappedCard;
}

export const COLLECTOR_CARD_WIDTH = 1080;
export const COLLECTOR_CARD_HEIGHT = 1350;
export const COLLECTOR_CARD_SIZES: Readonly<Record<CardExportFormat, { width: number; height: number }>> = {
  '4:5': { width: COLLECTOR_CARD_WIDTH, height: COLLECTOR_CARD_HEIGHT },
  '9:16': { width: COLLECTOR_CARD_WIDTH, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

// Reject ticker continuations and partial matches produced by backtracking over a number.
const USD_AMOUNT = /[+\-−]?\$[+\-−]?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:e[+\-]\d+|[KMBT])?(?:\/day)?(?![a-z0-9]|[.,]\d)/gi;
const hasUsd = (text: string) => text.search(USD_AMOUNT) !== -1;
const TOKEN_LABEL = /^(?:top holding|top token|favorite token|most traded(?: token)?|best trade)$/i;
const TOKEN_CONTEXT = /\b(?:top holding|top token|favorite token|most traded(?: token)?|best trade)[:·\s]+$/i;
const AMBIGUOUS_TICKER = /^\$\d+[KMBT]?$/;

function redactUsd(text: string, key: string, parent: Record<string, unknown>, numericTickers: ReadonlySet<string>): string {
  return text.replace(USD_AMOUNT, (amount: string, offset: number) => {
    // Numeric tickers and symbols like $1M can look exactly like USD values.
    if (AMBIGUOUS_TICKER.test(amount)) {
      const before = text.slice(0, offset);
      const after = text.slice(offset + amount.length);
      const caption = key === 'shareText' || key === 'shareLine';
      const symbolField = key === 'symbol'
        || (key === 'label' && 'pct' in parent) || (key === 'heroValue' && parent.id === 'intro');
      const tokenStat = key === 'value' && typeof parent.label === 'string' && TOKEN_LABEL.test(parent.label)
        && !before && (!after || after.startsWith(' · '));
      const titleTicker = key === 'title' && ((parent.id === 'intro' && before === 'Your year began with ')
        || (parent.id === 'top' && !before && /^ (?:led your swaps|anchored your bag)/.test(after))
        || (parent.id === 'podium' && !before && after.startsWith(' won the year')));
      const subtitleTicker = key === 'heroSub' && ((parent.id === 'top' && (before === 'of your swaps involved '
        || (!before && /^ is \d+% of it/.test(after))))
        || (parent.id === 'hallOfFame' && before === 'Matched profit on ')
        || (parent.id === 'podium' && !before && after.startsWith(" led the year's")));
      if ((symbolField && !before && !after) || tokenStat || titleTicker || subtitleTicker || TOKEN_CONTEXT.test(before)
        || (caption && numericTickers.has(amount))) return amount;
    }
    return '$•••';
  });
}

// Decks are plain data. Walk nested labels as well as headlines and stats so each renderer
// gets one redacted representation, including labels on rarely used wallet visuals.
type ExportTextRewrite = (text: string, key: string, parent: Record<string, unknown>) => string;

function mapExportText<T>(value: T, rewrite: ExportTextRewrite, key?: string, parent?: Record<string, unknown>): T;
function mapExportText(value: unknown, rewrite: ExportTextRewrite, key = '', parent: Record<string, unknown> = {}): unknown {
  if (typeof value === 'string') return rewrite(value, key, parent);
  if (Array.isArray(value)) return value.map((item) => mapExportText(item, rewrite));
  if (value && typeof value === 'object') {
    const fields = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(fields).map(([field, item]) => [field, mapExportText(item, rewrite, field, fields)]));
  }
  return value;
}

export function sanitizeDeckForExport(deck: WrappedDeck, privacy?: CollectorPrivacy): WrappedDeck {
  if (!privacy?.hideAmounts && !privacy?.hideAddress) return deck;
  const hideAddress = privacy.hideAddress && deck.kind === 'wallet';
  const numericTickers = new Set<string>();
  if (privacy.hideAmounts) {
    for (const card of deck.cards) {
      const symbols = [
        ...card.stats.filter(({ label }) => TOKEN_LABEL.test(label)).map(({ value }) => value.split(' · ', 1)[0]),
        ...(card.bars?.map(({ label }) => label) ?? []),
        ...(card.podium?.map(({ symbol }) => symbol) ?? []),
        card.firstSwapVisual?.symbol,
        card.ladderVisual?.symbol,
        card.id === 'intro' ? card.heroValue : undefined,
      ];
      for (const symbol of symbols) {
        if (symbol && /^\$\d+$/.test(symbol)) numericTickers.add(symbol);
      }
    }
  }
  const sanitized = mapExportText(deck, (text, key, parent) => {
    if (privacy.hideAmounts) text = redactUsd(text, key, parent, numericTickers);
    if (hideAddress) {
      if (deck.address) text = text.replaceAll(deck.address, '••••');
      if (deck.packStamp) text = text.replaceAll(deck.packStamp, '••••');
      text = text.replace(/WLT-[a-z0-9]+/gi, 'WLT-••••');
    }
    return text;
  });
  if (hideAddress) {
    sanitized.packStamp = 'WALLET · 2026';
    delete sanitized.address;
  }
  if (privacy.hideAmounts) {
    deck.cards.forEach((card, i) => {
      const safe = sanitized.cards[i];
      if (safe.heroValue.includes('$•••') || card.countUp?.prefix?.includes('$')) delete safe.countUp;
      if (card.bars?.some((bar) => hasUsd(bar.valueText))) {
        delete safe.bars;
        if (deck.kind === 'wallet' && card.id === 'top') safe.heroSub = 'Total portfolio value';
      }
      if (card.rhythm?.some((bar) => hasUsd(bar.valueText))) delete safe.rhythm;
      if (card.podium?.some((item) => hasUsd(item.valueText))) delete safe.podium;
      const chart = card.chart;
      if (chart && (hasUsd(chart.yMinLabel) || hasUsd(chart.yMaxLabel)
        || chart.points.some((point) => hasUsd(point.valueText)) || chart.pins.some((pin) => hasUsd(pin.label)))) {
        delete safe.chart;
      }
    });
  }
  return sanitized;
}

const FONT = "Outfit, system-ui, -apple-system, 'Segoe UI', sans-serif";

const IVORY = '#f4f1ea';
const MUTED = '#b9b4d2';
const OBSIDIAN = '#08061a';
const CARD_FILL = '#15122a';
const PANEL = '#1c183c';

const TIER_FRAME: Record<WrappedHoloTier, string> = {
  'GENESIS FOIL': '#f4b942',
  'SOLANA MASTER': '#f4b942',
  'APEX RARE': '#4fd1a5',
  'FIELD RARE': '#6ea8fe',
  SPECIMEN: IVORY,
};

const TONE_FILL = { up: '#4fd1a5', down: '#f07167', accent: '#f4b942', default: IVORY } as const;

/** Art window geometry. */
interface ArtBox {
  AX: number;
  AY: number;
  AW: number;
  AH: number;
}

/** Every vertical position on the card, for one format. */
interface CardLayout {
  H: number;
  box: ArtBox;
  titleY: number;
  heroY: number;
  shareY: number;
  traitsY: number;
  /** The stat grid's top edge, with and without a trait row above it. */
  gridTop: (hasTraits: boolean) => number;
  rowH: number;
}

function layoutFor(format: CardExportFormat): CardLayout {
  const H = COLLECTOR_CARD_SIZES[format].height;
  if (format === '1:1') {
    return {
      H, box: { AX: 88, AY: 146, AW: 904, AH: 280 },
      titleY: 472, heroY: 584, shareY: 630, traitsY: 651,
      gridTop: (hasTraits) => hasTraits ? 712 : 670, rowH: 110,
    };
  }
  const tall = H > COLLECTOR_CARD_HEIGHT;
  const box = { AX: 88, AY: 156 + (tall ? 60 : 0), AW: 904, AH: tall ? 830 : 488 };
  const artBottom = box.AY + box.AH;
  const titleY = artBottom + (tall ? 84 : 48);
  const heroY = titleY + (tall ? 129 : 113);
  const shareY = heroY + 49;
  const traitsY = shareY + 26;
  const gridGap = tall ? 40 : 0;
  return {
    H,
    box,
    titleY,
    heroY,
    shareY,
    traitsY,
    gridTop: (hasTraits) => (hasTraits ? traitsY + 80 : traitsY + 48) + gridGap,
    rowH: 118 + (tall ? 50 : 0),
  };
}

function esc(value: unknown): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r1 = (n: number): string => n.toFixed(1);

/** Rough Outfit advance width; good enough to size pills and shrink long values to fit. */
const textWidth = (s: string, size: number, spacing = 0): number => s.length * (size * 0.56 + spacing);

const fitSize = (s: string, max: number, maxWidth: number, spacing = 0): number =>
  Math.max(18, Math.min(max, Math.floor(maxWidth / Math.max(1, s.length) / 0.56 - spacing)));

/** The card's creature: a persona master, or the gecko (cheer pose) for the Solana pack. */
function creatureKey(key: string | undefined): ArtKey {
  if (!key || key === 'gecko') return 'cheer';
  return Object.hasOwn(ART, key) ? (key as ArtKey) : 'cheer';
}

/** Fit an ART asset into a box, centred horizontally and aligned on its centre or bottom. */
function placeArt(key: ArtKey, cx: number, y: number, boxW: number, boxH: number, align: 'center' | 'bottom' = 'bottom'): string {
  const asset = ART[key];
  const [minX, minY, w, h] = asset.viewBox.split(/[\s,]+/).map(Number);
  if (![minX, minY, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return '';
  const s = Math.min(boxW / w, boxH / h);
  const tx = cx - (minX + w / 2) * s;
  const ty = y - (minY + (align === 'center' ? h / 2 : h)) * s;
  return `<g transform="translate(${r1(tx)} ${r1(ty)}) scale(${s.toFixed(3)})">${asset.body}</g>`;
}

interface Terrain {
  strata: string[];
  priceLine: string;
  trail: string;
  pointAt: (frac: number) => [number, number];
}

/** Three stacked ridges and the SOL price line on a log scale across the card's trailing window. */
function miniTerrain(world: WorldData, days: number, sinceTs: number | null, { AX, AY, AW, AH }: ArtBox): Terrain {
  const daily = wrappedYearDaily(world, days);
  if (daily.length < 2) {
    return { strata: [], priceLine: '', trail: '', pointAt: (frac) => [AX + frac * AW, AY + AH - 96] };
  }
  const firstTs = daily[0].ts;
  const lastTs = daily[daily.length - 1].ts;
  const { lo, hi } = computeLogBounds(daily);
  const priceAt = buildPriceSampler(daily);
  const top = AY + AH * 0.34;
  const bottom = AY + AH - 96;
  const span = Math.max(1e-9, hi - lo);
  const Y = (p: number) => bottom - ((Math.log(Math.max(1e-6, p)) - lo) / span) * (bottom - top);
  const X = (ts: number) => AX + ((ts - firstTs) / Math.max(1, lastTs - firstTs)) * AW;
  const pointAt = (frac: number): [number, number] => [AX + frac * AW, Y(priceAt(firstTs + frac * (lastTs - firstTs)))];
  const pts = daily.map(({ ts, price }) => [X(ts), Y(price), ts] as const);
  const ridge = (dy: number) =>
    `M${pts.map(([x, y]) => `${r1(x)},${r1(y + dy)}`).join(' L')} L${r1(AX + AW)},${r1(AY + AH)} L${r1(AX)},${r1(AY + AH)}Z`;
  const line = (ps: typeof pts) => (ps.length > 1 ? `M${ps.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' L')}` : '');
  const trailStart = sinceTs === null ? lastTs : Math.max(firstTs, sinceTs);
  const trail = trailStart < lastTs
    ? line([[X(trailStart), Y(priceAt(trailStart)), trailStart], ...pts.filter(([, , ts]) => ts > trailStart)])
    : '';
  return {
    strata: [ridge(0), ridge(14), ridge(34)],
    priceLine: line(pts),
    trail,
    pointAt,
  };
}

function holoTerrain(deck: WrappedDeck, card: WrappedCard, world: WorldData, box: ArtBox): Terrain | null {
  if (card.showTerrain === false) return null;
  const sinceTs = deck.kind === 'wallet' && card.highlightSinceDate ? Date.parse(`${card.highlightSinceDate}T00:00:00Z`) : NaN;
  return miniTerrain(world, card.terrainDays ?? WRAPPED_YEAR_DAYS, Number.isFinite(sinceTs) ? sinceTs : null, box);
}

function hatchTrail(terrain: Terrain | null): string {
  return terrain?.trail ? `<path d="${terrain.trail}" fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><path d="${terrain.trail}" fill="none" stroke="#f4b942" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>` : '';
}

function statValue(value: string, x: number, y: number, width: number, tone: keyof typeof TONE_FILL, maxSize = 40): string {
  let lines = [value];
  let size = fitSize(value, maxSize, width);
  if (size < 34) {
    const words = value.trim().split(/\s+/);
    const breaks = words.slice(0, -1).flatMap((word, index) => /[+/&]$/.test(word)
      ? [] : [[words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')]]);
    for (const pair of breaks) {
      const pairSize = Math.min(...pair.map((line) => fitSize(line, maxSize, width)));
      if (pairSize > size) {
        lines = pair;
        size = pairSize;
      }
    }
  }
  return `<text x="${x}" y="${y}" fill="${TONE_FILL[tone]}" font-size="${size}" font-weight="700" style="font-variant-numeric:tabular-nums">${lines.map((line, i) => `<tspan x="${x}" dy="${i ? '1.12em' : 0}"${textWidth(line, size) > width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(line)}</tspan>`).join('')}</text>`;
}

function traitChips(traits: string[], y: number): string {
  if (!traits.length) return '';
  const size = 24;
  const gap = 16;
  const widths = traits.map((t) => textWidth(t, size) + 48);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (traits.length - 1);
  let x = 540 - total / 2;
  return traits
    .map((t, i) => {
      const w = widths[i];
      const chip =
        `<rect x="${r1(x)}" y="${y}" width="${r1(w)}" height="48" rx="24" fill="${PANEL}" stroke="${IVORY}" stroke-opacity=".35" stroke-width="1.5"/>` +
        `<text x="${r1(x + w / 2)}" y="${y + 32}" text-anchor="middle" fill="${IVORY}" font-size="${size}" font-weight="500">${esc(t)}</text>`;
      x += w + gap;
      return chip;
    })
    .join('');
}

function buildPortraitHoloSvg(deck: WrappedDeck, world: WorldData, holo: WrappedCard, fontCss: string, format: CardExportFormat, palette?: CardPalette): string {
  const W = COLLECTOR_CARD_WIDTH;
  const { H, box, titleY, heroY, shareY, traitsY, gridTop: gridTopFor, rowH } = layoutFor(format);
  const { AX, AY, AW, AH } = box;
  const isFinale = holo.rarity === 'holo';
  const cardFill = holo.palette?.[2] ?? CARD_FILL;
  const frame = palette?.[0] ?? TIER_FRAME[deck.holoTier];
  const terrain = holoTerrain(deck, holo, world, box);
  const strataFill = palette ?? ['#3b4a92', '#2b3577', '#1e2559'];
  const groundY = AY + AH - 64;
  const creature = placeArt(creatureKey(holo.creature ?? deck.personaId), 540, groundY + 6, 500, AH * 0.5);

  const edition = deck.packEdition.toUpperCase();
  const tierText = isFinale ? deck.holoTier : holo.rarityLabel;
  const pillW = tierText.length * (21 * 0.7 + 2) + 40;
  const pillX = 992 - pillW;
  const serial = `#${holo.serial}`;

  const title = holo.title;
  const traits = (holo.traits ?? []).slice(0, 2);
  // A wallet card prints its four personal facts (top token, home DEX, swaps, best trade or their fallbacks).
  const stats = holo.stats.slice(0, 4);
  const gridTop = gridTopFor(traits.length > 0);
  const windowLine = `${deck.windowLabel} · last 12 months`;
  const footer = `Origins · ${COINGECKO_ATTRIBUTION_TEXT}${holo.source.includes('DeFiLlama') ? ' · DeFiLlama' : ''}`;
  const cellPad = (rowH - 110) / 2;

  // Foil: diagonal white bands across the art window, very low opacity.
  const stripes = [0, 1, 2, 3, 4, 5]
    .map((i) => `<rect x="${AX - 300 + i * 220}" y="${AY - 200}" width="${i % 2 ? 46 : 96}" height="${AH + 400}" fill="#fff" opacity="${i % 2 ? 0.05 : 0.07}" transform="rotate(24 ${AX + AW / 2} ${AY + AH / 2})"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">
  <defs>
    ${fontCss ? `<style>${fontCss}</style>` : ''}
    <linearGradient id="cc-sky" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${palette?.[0] ?? '#495a9e'}"/><stop offset=".6" stop-color="${palette?.[1] ?? '#244da8'}"/><stop offset="1" stop-color="${palette?.[2] ?? '#171147'}"/></linearGradient>
    <radialGradient id="cc-glow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <clipPath id="cc-art"><rect x="${AX}" y="${AY}" width="${AW}" height="${AH}" rx="28"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="${OBSIDIAN}"/>
  <rect x="24" y="24" width="1032" height="${H - 48}" rx="58" fill="${cardFill}" stroke="${frame}" stroke-width="12"/>
  <rect x="46" y="46" width="988" height="${H - 92}" rx="40" fill="none" stroke="${frame}" stroke-opacity=".55" stroke-width="1.5"/>
  <rect x="54" y="54" width="972" height="${H - 108}" rx="34" fill="none" stroke="${frame}" stroke-opacity=".25" stroke-width="1"/>

  ${placeArt('mark', 116, 122, 58, 42)}
  <text x="152" y="111" fill="${IVORY}" font-size="21" font-weight="700" letter-spacing="2">${esc(edition)}</text>
  <text x="${r1(pillX - 18)}" y="111" text-anchor="end" fill="${MUTED}" font-size="21" font-weight="500" style="font-variant-numeric:tabular-nums">${esc(serial)}</text>
  <rect x="${r1(pillX)}" y="80" width="${r1(pillW)}" height="44" rx="22" fill="${frame}"/>
  <text x="${r1(pillX + pillW / 2)}" y="110" text-anchor="middle" fill="${INK}" font-size="21" font-weight="700" letter-spacing="2">${esc(tierText)}</text>

  <g clip-path="url(#cc-art)">
    <rect x="${AX}" y="${AY}" width="${AW}" height="${AH}" fill="url(#cc-sky)"/>
    <circle cx="${AX + AW - 170}" cy="${AY + 130}" r="170" fill="url(#cc-glow)" opacity=".22"/>
    <circle cx="${AX + AW - 170}" cy="${AY + 130}" r="62" fill="${IVORY}" opacity=".9"/>
    <circle cx="${AX + 150}" cy="${AY + 96}" r="3" fill="${IVORY}" opacity=".7"/>
    <circle cx="${AX + 290}" cy="${AY + 60}" r="2" fill="${IVORY}" opacity=".6"/>
    <circle cx="${AX + 420}" cy="${AY + 128}" r="2.5" fill="${IVORY}" opacity=".5"/>
    ${terrain ? terrain.strata.map((d, i) => `<path d="${d}" fill="${strataFill[i]}"/>`).join('') : ''}
    ${terrain?.priceLine ? `<path d="${terrain.priceLine}" fill="none" stroke="${IVORY}" stroke-opacity=".5" stroke-width="3" stroke-linejoin="round"/>` : ''}
    ${hatchTrail(terrain)}
    <path d="M${AX},${groundY - 6} C${AX + 260},${groundY - 26} ${AX + AW - 260},${groundY - 26} ${AX + AW},${groundY - 6} L${AX + AW},${AY + AH} L${AX},${AY + AH}Z" fill="#141640"/>
    <ellipse cx="540" cy="${groundY + 4}" rx="200" ry="16" fill="${INK}" opacity=".45"/>
    ${creature}
    ${stripes}
  </g>
  <rect x="${AX}" y="${AY}" width="${AW}" height="${AH}" rx="28" fill="none" stroke="${frame}" stroke-opacity=".7" stroke-width="3"/>

  ${lettered(title, 540, titleY, 40, 860, IVORY, 'middle')}
  ${lettered(holo.heroValue, 540, heroY, format === '9:16' ? 140 : 119, 860, TONE_FILL.accent, 'middle', -1, 800)}
  ${lettered(holo.heroSub, 540, shareY, 28, 860, MUTED, 'middle')}
  ${traitChips(traits, traitsY)}

  <line x1="88" y1="${gridTop}" x2="992" y2="${gridTop}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="88" y1="${gridTop + rowH}" x2="992" y2="${gridTop + rowH}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="88" y1="${gridTop + rowH * 2}" x2="992" y2="${gridTop + rowH * 2}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="540" y1="${gridTop}" x2="540" y2="${gridTop + rowH * 2}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  ${stats
    .map(({ label, value, tone }, i) => {
      const x = i % 2 ? 572 : 112;
      const y = gridTop + cellPad + Math.floor(i / 2) * rowH;
      return lettered(formatStatLabel(label), x, y + 26, 22, 400, MUTED, 'start', 1.5)
        + statValue(value, x, y + 62, 400, tone ?? 'default');
    })
    .join('')}

  <text x="540" y="${H - 94}" text-anchor="middle" fill="${IVORY}" font-size="23" font-weight="700" letter-spacing="1.5" style="font-variant-numeric:tabular-nums">${esc(windowLine.toUpperCase())}</text>
  <text x="540" y="${H - 66}" text-anchor="middle" fill="${MUTED}" font-size="21" font-weight="500">${esc(footer)}</text>
</svg>`;
}

function lettered(text: string, x: number, y: number, size: number, maxWidth: number, fill = IVORY, anchor = 'start', spacing = 0, weight = 700): string {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" font-size="${fitSize(text, size, maxWidth, spacing)}" font-weight="${weight}" letter-spacing="${spacing}">${esc(text)}</text>`;
}

function formatStatLabel(label: string): string {
  // Expand "12m" (months) before uppercasing so exports read "12 MO MOVES", not "12M MOVES" (millions).
  return label.replace(/\b(\d+)m\b/gi, '$1 mo').toUpperCase();
}

function ledger(stats: WrappedCard['stats'], x: number, y: number, width: number, accent: string, story = false): string {
  const columnWidth = width / 2;
  const rowHeight = story ? 176 : 108;
  const labelSize = story ? 26 : 20;
  const labelWidth = columnWidth - (story ? 90 : 26);
  const valueSize = story ? 52 : 40;
  return stats.slice(0, 4).map(({ label, value, tone }, i) => {
    const left = x + (i % 2) * columnWidth;
    const top = y + Math.floor(i / 2) * rowHeight;
    return `<path d="M${left} ${top}h${columnWidth - 24}" stroke="${accent}" opacity=".38"/>`
      + lettered(formatStatLabel(label), left, top + (story ? 32 : 26), labelSize, labelWidth, MUTED, 'start', 1.5)
      + statValue(value, left, top + (story ? 94 : 62), columnWidth - 26, tone ?? 'default', valueSize);
  }).join('');
}

function collectorFooter(card: WrappedCard): string {
  return `Origins · ${COINGECKO_ATTRIBUTION_TEXT}${card.source.includes('DeFiLlama') ? ' · DeFiLlama' : card.source.includes('Helius') ? ' · Helius' : ''}`;
}

function layoutStrata(deck: WrappedDeck, world: WorldData, format: CollectorFormat) {
  const { width: w, height: h } = COLLECTOR_CARD_SIZES[format];
  const wide = format === '16:9';
  const terrain = miniTerrain(world, WRAPPED_YEAR_DAYS, null, { AX: 0, AY: h * .36, AW: w, AH: h * .64 });
  const milestones = new Map<string, { frac: number; dateLabel: string; names: Set<string> }>();
  for (const stop of terrain.priceLine ? buildJourneyStops(deck, world) : []) {
    if (!stop.date || stop.cardId === 'finale' || /^(Hatched|First seen) /.test(stop.label)) continue;
    const [dateLabel, name] = stop.label.split(' · ');
    const milestone = milestones.get(stop.date) ?? { frac: stop.frac, dateLabel, names: new Set<string>() };
    milestone.names.add(name);
    milestones.set(stop.date, milestone);
  }
  const colors = ['#f4b942', '#4fd1a5', '#f07167'];
  const maxFontSize = wide ? 40 : 33;
  const pillHeight = maxFontSize + (wide ? 26 : 27);
  const inset = 48;
  const padding = 24;
  const gap = 24;
  const maxWidth = w - 2 * inset;
  const minY = h * .47;
  const maxY = h - 88 - pillHeight;
  const [creatureX, creatureY] = terrain.pointAt(wide ? .5 : .73);
  const creatureWidth = w * (wide ? .18 : .29);
  const creatureHeight = h * .18;
  // placeArt fits every creature inside this bottom-aligned box.
  const mascot = { left: creatureX - creatureWidth / 2, right: creatureX + creatureWidth / 2, top: creatureY - creatureHeight, bottom: creatureY };
  const entries = [...milestones.values()].map(({ frac, dateLabel, names }) => ({
    point: terrain.pointAt(frac),
    label: `${dateLabel} · ${[...names].join(' + ')}`,
  }));
  const markers = entries.map(({ point: [x, y] }) => ({ left: x - 17, right: x + 17, top: y - 17, bottom: y + 17 }));
  const placed: { left: number; right: number; top: number; bottom: number }[] = [];
  const pins: { label: string; stem: string; pill: string }[] = [];
  // Keep earlier deck milestones when the ridge runs out of room.
  for (const [i, { point: [x, y], label }] of entries.entries()) {
    const fontSize = fitSize(label, maxFontSize, maxWidth - 2 * padding);
    const naturalWidth = textWidth(label, fontSize) + 2 * padding;
    const width = Math.min(maxWidth, naturalWidth);
    const left = Math.max(inset, Math.min(w - inset - width, x - width / 2));
    const right = left + width;
    const obstacles = [mascot, ...markers, ...placed].filter((box) => left < box.right + gap && right > box.left - gap);
    const preferred = y + 26;
    const candidates = [preferred, ...obstacles.flatMap((box) => [box.bottom + gap, box.top - pillHeight - gap])];
    const top = candidates.map((candidate) => Math.max(minY, Math.min(maxY, candidate)))
      .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))
      .find((candidate) => obstacles.every((box) => candidate >= box.bottom + gap || candidate <= box.top - pillHeight - gap));
    if (top === undefined) continue;
    placed.push({ left, right, top, bottom: top + pillHeight });
    const color = colors[i % colors.length];
    const stemX = Math.max(left + padding, Math.min(right - padding, x));
    const textFit = naturalWidth > maxWidth ? ` textLength="${width - 2 * padding}" lengthAdjust="spacingAndGlyphs"` : '';
    pins.push({
      label,
      stem: `<path d="M${x} ${y}L${stemX} ${top > y ? top : top + pillHeight}" stroke="${color}" fill="none" opacity=".8"/><circle cx="${x}" cy="${y}" r="17" fill="${color}" opacity=".24"/><circle cx="${x}" cy="${y}" r="6" fill="${color}"/>`,
      pill: `<rect x="${left}" y="${top}" width="${width}" height="${pillHeight}" rx="${pillHeight / 2}" fill="${OBSIDIAN}" stroke="${color}" stroke-opacity=".6"/><text x="${left + width / 2}" y="${top + pillHeight / 2}" dominant-baseline="central" text-anchor="middle" fill="${IVORY}" font-size="${fontSize}" font-weight="700"${textFit}>${esc(label)}</text>`,
    });
  }
  return { terrain, creatureX, creatureY, creatureWidth, creatureHeight, pins };
}

/** Milestone text in the order the Strata SVG draws its pills. */
export function getStrataDrawnMilestoneLabels(
  deck: WrappedDeck,
  world: WorldData,
  format: CollectorFormat,
  privacy?: CollectorPrivacy,
): string[] {
  return layoutStrata(sanitizeDeckForExport(deck, privacy), world, format).pins.map(({ label }) => label);
}

function buildStyledSvg(deck: WrappedDeck, world: WorldData, card: WrappedCard, fontCss: string, format: CardExportFormat, style: CollectorStyle, palette: CardPalette): string {
  const { width: w, height: h } = COLLECTOR_CARD_SIZES[format];
  const [accent, mid, deep] = palette;
  const wide = format === '16:9';
  const margin = wide ? 100 : 82;
  const content = w - margin * 2;
  const center = w / 2;
  const tier = card.rarity === 'holo' ? deck.holoTier : card.rarityLabel;
  const creature = creatureKey(card.creature ?? deck.personaId);
  const footer = collectorFooter(card);
  const edition = deck.packEdition.toUpperCase();
  const base = (defs: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${esc(FONT)}"><defs>${fontCss ? `<style>${fontCss}</style>` : ''}${defs}</defs>${body}</svg>`;
  const halo = `<radialGradient id="cc-halo"><stop stop-color="${accent}" stop-opacity=".48"/><stop offset=".55" stop-color="${mid}" stop-opacity=".19"/><stop offset="1" stop-color="${deep}" stop-opacity="0"/></radialGradient>`;

  if (style === 'specimen') {
    const story = format === '9:16';
    const markY = story ? 151 : 127;
    const heroY = story ? 478 : wide ? 331 : Math.max(324, h * .27);
    const portraitY = story ? 962 : h * (wide ? .54 : .51);
    const haloR = story ? 373 : Math.min(298, h * .155);
    const ledgerY = story ? 1400 : h - 302;
    const speciesFinale = card.rarity === 'holo' && deck.kind === 'wallet';
    const hero = speciesFinale ? card.title : card.heroValue;
    const headline = hero === card.title ? '' : card.title;
    return base(halo, `
      <rect width="${w}" height="${h}" fill="#100d24"/>
      <rect x="26" y="26" width="${w - 52}" height="${h - 52}" fill="none" stroke="${accent}" stroke-opacity=".75"/>
      <rect x="40" y="40" width="${w - 80}" height="${h - 80}" fill="none" stroke="${mid}" stroke-opacity=".4"/>
      ${placeArt('mark', center, markY, 78, 55)}
      ${lettered(edition, center, markY + 39, 24, content, MUTED, 'middle', 4)}
      ${lettered(tier, center, markY + 79, 27, content, accent, 'middle', 5)}
      <circle cx="${center}" cy="${portraitY}" r="${haloR * 1.24}" fill="url(#cc-halo)"/>
      <circle cx="${center}" cy="${portraitY}" r="${haloR * .88}" fill="none" stroke="${mid}" stroke-opacity=".38"/>
      <circle cx="${center}" cy="${portraitY}" r="${haloR}" fill="none" stroke="${accent}" stroke-opacity=".2"/>
      ${placeArt(creature, center, portraitY, haloR * 2, haloR * 1.62, 'center')}
      ${lettered(hero, center, heroY, story ? 176 : wide ? 155 : 124, content, IVORY, 'middle', -2)}
      ${headline ? lettered(headline, center, heroY + 44, 32, content, IVORY, 'middle') : ''}
      ${lettered(card.heroSub, center, heroY + (headline ? 78 : 44), 27, content, MUTED, 'middle')}
      ${ledger(card.stats, margin, ledgerY, content + 24, accent, story)}
      ${lettered(footer, margin, h - 59, 20, content * .66, MUTED)}
      ${lettered(card.serial, w - margin, h - 59, 20, content * .31, accent, 'end')}
    `);
  }

  if (style === 'strata') {
    const { terrain, creatureX, creatureY, creatureWidth, creatureHeight, pins } = layoutStrata(deck, world, format);
    const sky = `<linearGradient id="cc-strata-sky" x2="0" y2="1"><stop stop-color="${deep}"/><stop offset="1" stop-color="${mid}"/></linearGradient>`;
    return base(sky + halo, `
      <rect width="${w}" height="${h}" fill="url(#cc-strata-sky)"/>
      <circle cx="${w * .73}" cy="${h * .57}" r="${w * .4}" fill="url(#cc-halo)"/>
      ${terrain.strata.map((path, i) => `<path d="${path}" fill="${[mid, accent, deep][i]}"/>`).join('')}
      <path d="${terrain.priceLine}" fill="none" stroke="${accent}" stroke-width="4" stroke-linejoin="round"/>
      ${placeArt(creature, creatureX, creatureY, creatureWidth, creatureHeight)}
      ${pins.map(({ stem }) => stem).join('')}
      ${pins.map(({ pill }) => pill).join('')}
      ${placeArt('mark', margin + 31, 143, 62, 53)}
      ${lettered(edition, margin + 86, 129, 24, content - 86, IVORY, 'start', 3)}
      ${lettered(card.title, margin, h * .24, wide ? 100 : 82, content, IVORY, 'start', -1.5)}
      ${lettered(card.heroValue, margin, h * .39, wide ? 149 : 125, content * .8, accent, 'start', -2)}
      ${lettered(card.heroSub, margin, h * .44, 32, content, IVORY)}
      <rect y="${h - 76}" width="${w}" height="76" fill="${OBSIDIAN}"/>
      ${lettered(deck.windowLabel.toUpperCase(), margin, h - 31, 20, content / 2, accent, 'start', 2)}
      ${lettered(footer, w - margin, h - 31, 20, content / 2, IVORY, 'end')}
    `);
  }

  const box = { AX: margin, AY: 172, AW: 844, AH: 758 };
  const terrain = holoTerrain(deck, card, world, box);
  const right = box.AX + box.AW + 70;
  const copyWidth = w - margin - right;
  return base(halo + `
    <linearGradient id="cc-holo-foil" x1="0" y1="1" x2="1" y2="0"><stop stop-color="${mid}" stop-opacity="0"/><stop offset=".48" stop-color="${mid}" stop-opacity="0"/><stop offset=".52" stop-color="${IVORY}" stop-opacity=".35"/><stop offset=".64" stop-color="${accent}" stop-opacity=".06"/><stop offset="1" stop-color="${mid}" stop-opacity="0"/></linearGradient>
    <clipPath id="cc-holo-art"><rect x="${box.AX}" y="${box.AY}" width="${box.AW}" height="${box.AH}" rx="28"/></clipPath>`, `
    <rect width="${w}" height="${h}" fill="${OBSIDIAN}"/>
    <rect x="26" y="26" width="${w - 52}" height="${h - 52}" rx="49" fill="${deep}" stroke="${accent}" stroke-width="6"/>
    <rect x="43" y="43" width="${w - 86}" height="${h - 86}" rx="38" fill="none" stroke="${mid}" stroke-opacity=".4"/>
    ${placeArt('mark', margin + 30, 124, 60, 48)}
    ${lettered(edition, margin + 86, 109, 23, content, IVORY, 'start', 3)}
    ${lettered(card.serial, w - margin, 109, 23, content, MUTED, 'end')}
    <g clip-path="url(#cc-holo-art)">
      <rect x="${box.AX}" y="${box.AY}" width="${box.AW}" height="${box.AH}" fill="${deep}"/>
      <circle cx="${box.AX + box.AW / 2}" cy="470" r="440" fill="url(#cc-halo)"/>
      ${terrain?.strata.map((path, i) => `<path d="${path}" fill="${[mid, accent, deep][i]}" opacity=".24"/>`).join('') ?? ''}
      ${terrain ? `<path d="${terrain.priceLine}" fill="none" stroke="${accent}" stroke-opacity=".7" stroke-width="3"/>` : ''}
      ${hatchTrail(terrain)}
      ${placeArt(creature, box.AX + box.AW / 2, 826, 660, 480)}
      <rect x="${box.AX}" y="${box.AY}" width="${box.AW}" height="${box.AH}" fill="url(#cc-holo-foil)"/>
    </g>
    <rect x="${box.AX}" y="${box.AY}" width="${box.AW}" height="${box.AH}" rx="28" fill="none" stroke="${accent}" stroke-width="2"/>
    ${lettered(tier, right, 277, 26, copyWidth, accent, 'start', 4)}
    ${lettered(card.title, right, 414, 82, copyWidth, IVORY, 'start', -1)}
    ${lettered(card.heroValue, right, 552, 122, copyWidth, TONE_FILL.accent, 'start', -1, 800)}
    ${lettered(card.heroSub, right, 615, 30, copyWidth, MUTED)}
    ${ledger(card.stats, right, 697, copyWidth + 24, accent)}
    ${lettered(deck.windowLabel.toUpperCase(), margin, 984, 20, content, accent, 'start', 2)}
    ${lettered(footer, w - margin, 984, 20, content, MUTED, 'end')}
  `);
}

function exportSelection(deck: WrappedDeck, { privacy, card }: CollectorExportOptions): { deck: WrappedDeck; card: WrappedCard } {
  const selected = card ?? deck.cards.at(-1);
  if (!selected) throw new Error('There are no Wrapped cards to export.');
  if (!card) {
    const safe = sanitizeDeckForExport(deck, privacy);
    return { deck: safe, card: safe.cards[safe.cards.length - 1] };
  }
  const safe = sanitizeDeckForExport({ ...deck, cards: [...deck.cards, selected] }, privacy);
  return { deck: { ...safe, cards: safe.cards.slice(0, -1) }, card: safe.cards[safe.cards.length - 1] };
}

/** Build a standalone SVG at the selected export dimensions. */
export function buildCollectorCardSvg(
  deck: WrappedDeck, world: WorldData, fontCss = '', format: CardExportFormat = '4:5', options: CollectorExportOptions = {},
): string {
  const selected = exportSelection(deck, options);
  const size = options.format ?? format;
  const style = options.style ?? 'holo';
  if (style === 'holo' && size !== '16:9') {
    return buildPortraitHoloSvg(selected.deck, world, selected.card, fontCss, size, options.palette);
  }
  return buildStyledSvg(selected.deck, world, selected.card, fontCss, size, style, options.palette ?? selected.card.palette ?? PALETTES.finale);
}

const MOMENT_ACCENT: Record<CardAccent, string> = {
  amber: '#f4b942', gold: '#f4b942', teal: '#4fd1a5', sky: '#9cdfff', coral: '#f99c92',
};

function canvasText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = IVORY, weight = 700, maxWidth = 904) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth) ctx.font = `${weight} ${size * maxWidth / measured}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function canvasPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, color: string | CanvasGradient, border?: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, width = 0, start = 0, end = Math.PI * 2) {
  ctx.beginPath();
  ctx.arc(x, y, radius, start, end);
  if (width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function strokeLine(ctx: CanvasRenderingContext2D, color: string, width: number, points: ReadonlyArray<readonly [number, number]>) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Data and artwork use the same chart points and pins as the reveal. */
function drawMomentChart(ctx: CanvasRenderingContext2D, chart: WrappedChart, accent: string) {
  const left = 108, top = 65, right = 842, bottom = 343;
  const step = (right - left) / Math.max(chart.points.length - 1, 1);
  const points = chart.points.map(({ value }, i) => [
    left + step * i, bottom - (bottom - top) * (value - chart.yMin) / (chart.yMax - chart.yMin),
  ] as const);
  chart.points.forEach((p, i) => {
    if (!p.shaded) return;
    const x = points[i][0];
    ctx.fillStyle = accent + '24';
    ctx.fillRect(Math.max(left, x - step / 2), top, Math.min(right, x + step / 2) - Math.max(left, x - step / 2), bottom - top);
  });
  for (const y of [top, (top + bottom) / 2, bottom]) strokeLine(ctx, '#ffffff2b', 1, [[left, y], [right, y]]);
  canvasText(ctx, chart.yMaxLabel, 15, top + 7, 22, MUTED, 600, 82);
  canvasText(ctx, chart.yMinLabel, 15, bottom + 7, 22, MUTED, 600, 82);
  if (chart.kind === 'spikes') {
    for (const [x, y] of points) strokeLine(ctx, accent + 'bb', Math.max(2, step * 0.62), [[x, bottom], [x, y]]);
  } else {
    const trace = () => {
      ctx.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(([x, y], i) => {
        const [px, py] = points[i];
        const mid = (px + x) / 2;
        ctx.bezierCurveTo(mid, py, mid, y, x, y);
      });
    };
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, accent + '60');
    fill.addColorStop(1, accent + '06');
    ctx.beginPath();
    trace();
    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.beginPath();
    trace();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  for (const pin of chart.pins) {
    const [x, y] = points[pin.index];
    const color = pin.accent ? MOMENT_ACCENT[pin.accent] : accent;
    const labelX = Math.max(left, Math.min(x - 112, right - 224));
    const labelY = y < 118 ? y + 28 : y - 55;
    strokeLine(ctx, color, 2, [[x, y], [x, y < 118 ? labelY : labelY + 40]]);
    circle(ctx, x, y, 8, color);
    canvasPanel(ctx, labelX, labelY, 224, 40, 10, OBSIDIAN, color);
    ctx.textAlign = 'center';
    canvasText(ctx, pin.label, labelX + 112, labelY + 27, 22, IVORY, 700, 202);
    ctx.textAlign = 'left';
  }
  canvasText(ctx, chart.xStartLabel, left, bottom + 35, 22, MUTED);
  ctx.textAlign = 'right';
  canvasText(ctx, chart.xEndLabel, right, bottom + 35, 22, MUTED);
  ctx.textAlign = 'left';
}

function drawMomentVisual(ctx: CanvasRenderingContext2D, card: WrappedCard, accent: string) {
  const { ringCompare, firstSwapVisual, shieldVisual, ladderVisual, clockHours, chart, podium, bars, rhythm } = card;
  const tau = Math.PI * 2;
  const polar = (x: number, y: number, r: number, turn: number): [number, number] =>
    [x + r * Math.sin(tau * turn), y - r * Math.cos(tau * turn)];
  const ticks = (x: number, y: number, radius: number, count: number, major: number) => {
    for (let i = 0; i < count; i++) {
      strokeLine(ctx, i % major === 0 ? '#ffffffaa' : '#ffffff42', 2,
        [polar(x, y, radius, i / count), polar(x, y, radius - (i % major === 0 ? 13 : 6), i / count)]);
    }
  };

  if (ringCompare) {
    const x = 235, y = 200;
    const outer = MOMENT_ACCENT.sky;
    const ratio = parseFloat(ringCompare.innerValue.replace('~', '')) / (parseFloat(ringCompare.outerValue) * 1000);
    ticks(x, y, 169, 64, 8);
    ctx.shadowBlur = 22;
    ctx.shadowColor = outer;
    circle(ctx, x, y, 138, outer, 8);
    ctx.shadowColor = accent;
    circle(ctx, x, y, 101, accent, 9, -Math.PI / 2, -Math.PI / 2 + tau * ratio);
    ctx.shadowBlur = 0;
    circle(ctx, x, y, 101, accent + '55', 3);
    strokeLine(ctx, accent + '88', 2, [[x, y - 101], [424, y - 101], [424, 252], [448, 252]]);
    canvasText(ctx, ringCompare.outerValue, 469, 136, 72, outer);
    canvasText(ctx, ringCompare.outerLabel, 472, 174, 25, IVORY, 600);
    canvasText(ctx, card.heroValue, 469, 273, 80, accent);
    canvasText(ctx, ringCompare.innerLabel, 472, 312, 25, IVORY, 600);
    return;
  }

  if (card.visualKind === 'dual-client' && bars) {
    for (const [i, engine] of bars.entries()) {
      const x = 30 + i * 426;
      const color = MOMENT_ACCENT[engine.accent];
      const glass = ctx.createLinearGradient(x, 49, x + 394, 351);
      glass.addColorStop(0, color + '26');
      glass.addColorStop(1, '#111020');
      canvasPanel(ctx, x, 49, 394, 302, 26, glass, color + '77');
      const cx = x + 77, cy = 127;
      circle(ctx, cx, cy, 44, color, 4);
      circle(ctx, cx, cy, 12, color, 4);
      for (let spoke = 0; spoke < 6; spoke++) {
        strokeLine(ctx, color, 4, [polar(cx, cy, 13, spoke / 6), polar(cx, cy, 44, spoke / 6)]);
      }
      canvasText(ctx, engine.label, x + 31, 221, 37);
      canvasText(ctx, engine.valueText, x + 31, 264, 27, MUTED, 600);
      circle(ctx, x + 39, 306, 6, color);
      canvasText(ctx, 'Production', x + 55, 313, 22, IVORY, 600);
    }
    return;
  }

  if (firstSwapVisual || clockHours) {
    const x = 440, y = 200, radius = 178;
    circle(ctx, x, y, radius, accent + '15');
    circle(ctx, x, y, radius, accent, 3);
    ticks(x, y, radius - 11, 48, 4);
    circle(ctx, x, y, 115, accent + '55', 2);
    if (firstSwapVisual) {
      const { hourUtc, minuteUtc, symbol } = firstSwapVisual;
      strokeLine(ctx, MOMENT_ACCENT.gold, 8, [[x, y], polar(x, y, 96, (hourUtc + minuteUtc / 60) / 24)]);
      strokeLine(ctx, accent, 4, [[x, y], polar(x, y, 132, minuteUtc / 60)]);
      circle(ctx, x, y, 8, IVORY);
      canvasPanel(ctx, x - 94, 265, 188, 48, 24, OBSIDIAN, accent);
      ctx.textAlign = 'center';
      canvasText(ctx, symbol, x, 298, 28, IVORY, 700, 160);
      ctx.textAlign = 'left';
    } else if (clockHours) {
      const max = Math.max(1, ...clockHours);
      const peak = clockHours.indexOf(max);
      clockHours.forEach((value, hour) => {
        strokeLine(ctx, hour === peak ? MOMENT_ACCENT.gold : accent, 6,
          [polar(x, y, 62, hour / 24), polar(x, y, 68 + 70 * value / max, hour / 24)]);
      });
    }
    for (let i = 0; i < 4; i++) {
      if (clockHours && i * 6 === clockHours.indexOf(Math.max(...clockHours))) continue;
      const [tx, ty] = polar(x, y, 133, i / 4);
      ctx.textAlign = 'center';
      canvasText(ctx, String(i * 6).padStart(2, '0'), tx, ty + 8, 23, MUTED);
    }
    ctx.textAlign = 'left';
    return;
  }

  if (ladderVisual) {
    const { buyPrice, sellPrice, sinceYear } = ladderVisual;
    const ladder = ctx.createLinearGradient(0, 286, 840, 110);
    ladder.addColorStop(0, MOMENT_ACCENT.gold);
    ladder.addColorStop(1, MOMENT_ACCENT.teal);
    const path = [[46, 285], [318, 285], [561, 113], [834, 113]] as const;
    ctx.beginPath();
    path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.lineWidth = 8;
    ctx.strokeStyle = ladder;
    ctx.stroke();
    for (const [x, y, label, price, color] of [
      [60, 255, 'Average buy', buyPrice, MOMENT_ACCENT.gold],
      [581, 85, 'Average sell', sellPrice, MOMENT_ACCENT.teal],
    ] as const) {
      canvasText(ctx, label, x, y - 51, 24, MUTED, 600);
      canvasText(ctx, price, x, y, 44, color, 800, 245);
    }
    canvasText(ctx, `Since ${sinceYear}`, 60, 354, 24, MUTED, 600);
    const roi = card.stats.find((stat) => stat.label === 'Return');
    if (roi) {
      canvasPanel(ctx, 640, 251, 194, 63, 13, '#10362f', MOMENT_ACCENT.teal + 'aa');
      ctx.textAlign = 'center';
      canvasText(ctx, `${roi.value} ${roi.label.toLowerCase()}`, 737, 291, 28, IVORY, 700, 168);
      ctx.textAlign = 'left';
    }
    return;
  }

  if (shieldVisual) {
    const x = 440, y = 200;
    const green = MOMENT_ACCENT.teal;
    circle(ctx, x, y, 160, green + '55', 2);
    circle(ctx, x, y, 134, green + '25', 2);
    const dots = Math.min(36, shieldVisual.sendersCount);
    for (let i = 0; i < dots; i++) {
      const [dx, dy] = polar(x, y, 160, i / dots);
      circle(ctx, dx, dy, 4, green);
    }
    const shield = new Path2D('M440 87 534 118v72c0 55-34 94-94 126-60-32-94-71-94-126v-72Z');
    ctx.shadowColor = green;
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#134c3f';
    ctx.fill(shield);
    ctx.strokeStyle = green;
    ctx.lineWidth = 5;
    ctx.stroke(shield);
    ctx.shadowBlur = 0;
    strokeLine(ctx, IVORY, 9, [[404, 196], [431, 224], [481, 170]]);
    return;
  }

  if (chart) {
    drawMomentChart(ctx, chart, accent);
    return;
  }

  if (rhythm?.length) {
    const max = Math.max(1, ...rhythm.map((b) => b.value));
    const step = 816 / rhythm.length;
    rhythm.forEach((bar, i) => {
      const x = 32 + i * step, h = 244 * bar.value / max;
      const color = bar.highlight ? MOMENT_ACCENT.gold : accent;
      if (h > 0) canvasPanel(ctx, x + 9, 318 - h, step - 18, h, 6, color + (bar.partial ? '99' : ''));
      ctx.textAlign = 'center';
      canvasText(ctx, bar.label, x + step / 2, 352, 23, MUTED, 600, step - 4);
      if (bar.highlight) canvasText(ctx, bar.valueText, Math.max(74, Math.min(806, x + step / 2)), 58, 23, IVORY, 700, 140);
      ctx.textAlign = 'left';
    });
    if (card.rhythmCaption) canvasText(ctx, card.rhythmCaption, 32, 382, 22, MUTED, 600);
    return;
  }

  if (podium?.length || bars?.length) {
    const items = podium?.length ? podium.map((p) => ({
      label: p.symbol, pct: p.pct, valueText: p.valueText, accent: p.pct >= 0 ? 'teal' as const : 'coral' as const,
    })) : bars!;
    const positive = Math.max(0, ...items.map((b) => b.pct));
    const negative = Math.max(0, ...items.map((b) => -b.pct));
    const range = positive + negative || 1;
    const zero = 206 + 450 * negative / range;
    const row = Math.min(80, 334 / items.length);
    items.forEach((b, i) => {
      const y = (400 - row * items.length) / 2 + i * row;
      const dx = 450 * b.pct / range;
      const color = MOMENT_ACCENT[b.accent];
      canvasText(ctx, b.label, 32, y + 40, 28, IVORY, 700, 152);
      canvasPanel(ctx, 206, y + 16, 450, 28, 14, '#ffffff1c');
      if (dx) canvasPanel(ctx, Math.min(zero, zero + dx), y + 16, Math.abs(dx), 28, 10, color);
      canvasText(ctx, b.valueText === card.heroValue ? 'Leader' : b.valueText, 682, y + 40, 24, IVORY, 700, 158);
    });
    return;
  }

  if (card.split) {
    for (const [i, side] of [card.split.left, card.split.right].entries()) {
      const x = 32 + i * 420;
      canvasPanel(ctx, x, 93, 396, 214, 20, PANEL, accent + '77');
      canvasText(ctx, side.label, x + 32, 157, 25, MUTED);
      canvasText(ctx, side.value, x + 32, 223, 54, accent, 800, 332);
      if (side.sub) canvasText(ctx, side.sub, x + 32, 266, 25, IVORY, 600, 332);
    }
  }
}

function drawMomentCard(ctx: CanvasRenderingContext2D, card: WrappedCard, height: number) {
  const { width } = COLLECTOR_CARD_SIZES['4:5'];
  const [light, mid, deep] = card.palette ?? [MOMENT_ACCENT[card.accent], PANEL, OBSIDIAN];
  const extra = height - COLLECTOR_CARD_HEIGHT;
  const tritone = ctx.createLinearGradient(0, height, width, 0);
  tritone.addColorStop(0, deep);
  tritone.addColorStop(0.56, mid);
  tritone.addColorStop(1, light);
  ctx.fillStyle = OBSIDIAN;
  ctx.fillRect(0, 0, width, height);
  canvasPanel(ctx, 23, 23, width - 46, height - 46, 53, tritone);
  const shade = ctx.createLinearGradient(0, 23, 0, height - 23);
  shade.addColorStop(0, '#0c0a1ad9');
  shade.addColorStop(0.54, '#0c0a1a80');
  shade.addColorStop(1, '#0c0a1ae8');
  canvasPanel(ctx, 23, 23, width - 46, height - 46, 53, shade, light);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const x = 86, right = width - x;
  canvasText(ctx, card.serial, x, 117, 26, IVORY, 600);
  const badgeWidth = card.rarityLabel.length * 16 + 48;
  canvasPanel(ctx, right - badgeWidth, 79, badgeWidth, 55, 28, light);
  ctx.textAlign = 'center';
  canvasText(ctx, card.rarityLabel, right - badgeWidth / 2, 115, 23, OBSIDIAN, 800);
  ctx.textAlign = 'left';
  strokeLine(ctx, '#ffffff48', 2, [[x, 159], [right, 159]]);

  const copyShift = extra * 0.20;
  const heroInArt = !!card.ringCompare;
  canvasText(ctx, card.title, x, 253 + copyShift, 66, IVORY, 800);
  if (!heroInArt) canvasText(ctx, card.heroValue, x, 380 + copyShift, 120, IVORY, 800);
  const subY = (heroInArt ? 321 : 433) + copyShift;
  canvasText(ctx, card.heroSub, x, subY, 35, IVORY, 500);
  if (card.newsTag) {
    const w = Math.min(904, card.newsTag.length * 15 + 50);
    canvasPanel(ctx, x, subY + 36, w, 51, 25, '#0c0a1ad9', light + 'aa');
    canvasText(ctx, card.newsTag, x + 22, subY + 70, 25, IVORY, 600, w - 44);
  }

  const hasVisual = !!(card.chart || card.bars?.length || card.rhythm?.length || card.podium?.length
    || card.firstSwapVisual || card.ladderVisual || card.shieldVisual || card.ringCompare || card.clockHours || card.split);
  const artTop = subY + (card.newsTag ? 125 : 73);
  const stats = card.stats.filter((stat) => !card.ladderVisual || stat.label !== 'Return');
  const artHeight = height - artTop - (stats.length ? 238 : 179) - extra * 0.19;
  if (hasVisual) {
    canvasPanel(ctx, x, artTop, right - x, artHeight, 29, '#0c0a1ac9', light + '7a');
    const scale = Math.min(1, artHeight / 420);
    ctx.save();
    ctx.translate((width - 880 * scale) / 2, artTop + (artHeight - 400 * scale) / 2);
    ctx.scale(scale, scale);
    drawMomentVisual(ctx, card, light);
    ctx.restore();
  }

  const statWidth = (right - x) / Math.max(1, stats.length);
  stats.forEach((stat, i) => {
    const sx = x + statWidth * i;
    canvasText(ctx, stat.label, sx, height - 164, 24, IVORY, 600, statWidth - 24);
    canvasText(ctx, stat.value, sx, height - 111, 43, TONE_FILL[stat.tone ?? 'default'], 800, statWidth - 24);
  });
  strokeLine(ctx, '#ffffff48', 2, [[x, height - 88], [right, height - 88]]);
  canvasText(ctx, card.source, x, height - 54, 22, IVORY, 500);
}

function resolveOptions(
  formatOrOptions: CardExportFormat | CollectorExportOptions,
  cardOrOptions?: WrappedCard | CollectorExportOptions,
  options?: CollectorExportOptions,
): CollectorExportOptions {
  const selection = cardOrOptions && ('id' in cardOrOptions ? { card: cardOrOptions } : cardOrOptions);
  const base = typeof formatOrOptions === 'string' ? { format: formatOrOptions } : formatOrOptions;
  return { ...base, ...selection, ...options };
}

/** Render the selected moment, or a collector card for the pack. */
export async function renderCollectorCardBlob(
  deck: WrappedDeck, world: WorldData, formatOrOptions: CardExportFormat | CollectorExportOptions = '4:5',
  cardOrOptions?: WrappedCard | CollectorExportOptions, options?: CollectorExportOptions,
): Promise<Blob> {
  const config = resolveOptions(formatOrOptions, cardOrOptions, options);
  const format = config.format ?? '4:5';
  const { width, height } = COLLECTOR_CARD_SIZES[format];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot export images.');

  if (config.card && config.card.rarity !== 'holo' && !config.style && format !== '16:9') {
    await document.fonts.ready;
    const { card } = exportSelection(deck, config);
    drawMomentCard(ctx, { ...card, palette: config.palette ?? card.palette }, height);
  } else {
    const svg = buildCollectorCardSvg(deck, world, await embeddedOutfitCss(), format, config);
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      image.src = svgUrl;
      await image.decode();
      ctx.drawImage(image, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The collector card PNG could not be encoded.'))), 'image/png');
  });
}

/** The PNG's file name includes the edition or wallet and, for moments, the selected card. */
export function collectorCardFileName(
  deck: WrappedDeck, formatOrOptions: CardExportFormat | CollectorExportOptions = '4:5',
  cardOrOptions?: WrappedCard | CollectorExportOptions | CollectorPrivacy, options?: CollectorExportOptions | CollectorPrivacy,
): string {
  const selection = cardOrOptions && 'hideAddress' in cardOrOptions ? { privacy: cardOrOptions } : cardOrOptions;
  const overrides = options && 'hideAddress' in options ? { privacy: options } : options;
  const { format = '4:5', card, style, privacy } = resolveOptions(formatOrOptions, selection, overrides);
  const tag = deck.kind === 'wallet'
    ? privacy?.hideAddress ? '' : deck.address?.slice(0, 8) ?? 'wallet'
    : deck.packEdition.slice(-4);
  const shape = { '4:5': '', '9:16': 'story', '1:1': 'square', '16:9': 'landscape' }[format];
  return ['solana-wrapped', tag, card?.rarity !== 'holo' ? card?.id : '', style === 'holo' ? '' : style, shape]
    .filter(Boolean).join('-') + '.png';
}

/** Render and download the collector card PNG. */
export async function downloadCollectorCard(
  deck: WrappedDeck, world: WorldData, formatOrOptions: CardExportFormat | CollectorExportOptions = '4:5',
  cardOrOptions?: WrappedCard | CollectorExportOptions, options?: CollectorExportOptions,
): Promise<void> {
  const config = resolveOptions(formatOrOptions, cardOrOptions, options);
  const blob = await renderCollectorCardBlob(deck, world, config);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = collectorCardFileName(deck, config);
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
