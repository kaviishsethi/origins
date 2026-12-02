// Solana Wrapped collector card export: the Holo finale (the deck's last card) as a PNG, in 4:5
// (1080×1350, the X feed) or 9:16 (1080×1920, Stories and the mobile share sheet). The taller format keeps
// the same header and spreads its extra 570 px over every band (room above the art, a taller art window, the
// gaps around the title and traits, and taller stat rows), so no band is left empty.
//
// Same pipeline as the wallet share card (wallet/exportCard.ts): one self-contained SVG string with the
// real master creature from ART, a mini terrain of the Wrapped year (the trailing 365 days of world.daily),
// and Outfit inlined as data:
// URIs, rasterised client-side through <img> → <canvas>. Nothing external is referenced, so the canvas is
// never CORS-tainted. Flat editorial palette only; the foil is white stripes at low opacity.

import { ART, type ArtKey } from '../art/registry.ts';
import { INK } from '../world/palettes.ts';
import { buildPriceSampler, computeLogBounds } from '../world/terrain.ts';
import type { WorldData } from '../../../shared/types.ts';
import { embeddedOutfitCss } from '../wallet/exportCard.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';
import { WRAPPED_YEAR_DAYS, wrappedYearDaily, type WrappedDeck, type WrappedHoloTier } from './wrappedDeck.ts';

export type CardExportFormat = '4:5' | '9:16';

export const COLLECTOR_CARD_WIDTH = 1080;
export const COLLECTOR_CARD_HEIGHT = 1350;
export const COLLECTOR_CARD_SIZES: Readonly<Record<CardExportFormat, { width: number; height: number }>> = {
  '4:5': { width: COLLECTOR_CARD_WIDTH, height: COLLECTOR_CARD_HEIGHT },
  '9:16': { width: COLLECTOR_CARD_WIDTH, height: 1920 },
};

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
  shareY: number;
  traitsY: number;
  /** The stat grid's top edge, with and without a trait row above it. */
  gridTop: (hasTraits: boolean) => number;
  rowH: number;
}

/**
 * 4:5 is the base. 9:16's extra height is spread over every band, top to bottom: 60 px above the art, 330 px
 * of art, 40 px around the title, 40 px above the grid and 50 px on each of the two stat rows (570 in all).
 */
function layoutFor(format: CardExportFormat): CardLayout {
  const H = COLLECTOR_CARD_SIZES[format].height;
  const tall = H > COLLECTOR_CARD_HEIGHT;
  const box = { AX: 88, AY: 156 + (tall ? 60 : 0), AW: 904, AH: 548 + (tall ? 330 : 0) };
  const artBottom = box.AY + box.AH;
  const titleY = artBottom + 98 + (tall ? 40 : 0);
  const traitsY = titleY + 98;
  const gridGap = tall ? 40 : 0;
  return {
    H,
    box,
    titleY,
    shareY: titleY + 52,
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
  return key in ART ? (key as ArtKey) : 'cheer';
}

/** Fit an ART asset into a box, centred horizontally and standing on `bottom`. */
function placeArt(key: ArtKey, cx: number, bottom: number, boxW: number, boxH: number): string {
  const asset = ART[key];
  const [minX, minY, w, h] = asset.viewBox.split(/[\s,]+/).map(Number);
  if (![minX, minY, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return '';
  const s = Math.min(boxW / w, boxH / h);
  const tx = cx - (minX + w / 2) * s;
  const ty = bottom - (minY + h) * s;
  return `<g transform="translate(${r1(tx)} ${r1(ty)}) scale(${s.toFixed(3)})">${asset.body}</g>`;
}

interface Terrain {
  strata: string[];
  priceLine: string;
  trail: string;
}

/** Three stacked ridges and the SOL price line on a log scale across the card's trailing window. */
function miniTerrain(world: WorldData, days: number, sinceTs: number | null, { AX, AY, AW, AH }: ArtBox): Terrain {
  const daily = wrappedYearDaily(world, days);
  if (daily.length < 2) return { strata: [], priceLine: '', trail: '' };
  const firstTs = daily[0].ts;
  const lastTs = daily[daily.length - 1].ts;
  const { lo, hi } = computeLogBounds(daily);
  const priceAt = buildPriceSampler(daily);
  const top = AY + AH * 0.34;
  const bottom = AY + AH - 96;
  const span = Math.max(1e-9, hi - lo);
  const Y = (p: number) => bottom - ((Math.log(Math.max(1e-6, p)) - lo) / span) * (bottom - top);
  const X = (ts: number) => AX + ((ts - firstTs) / Math.max(1, lastTs - firstTs)) * AW;
  const N = 140;
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const ts = firstTs + ((lastTs - firstTs) * i) / N;
    pts.push([X(ts), Y(priceAt(ts)), ts]);
  }
  const ridge = (dy: number) =>
    `M${pts.map(([x, y]) => `${r1(x)},${r1(y + dy)}`).join(' L')} L${r1(AX + AW)},${r1(AY + AH)} L${r1(AX)},${r1(AY + AH)}Z`;
  const line = (ps: typeof pts) => (ps.length > 1 ? `M${ps.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' L')}` : '');
  return {
    strata: [ridge(0), ridge(14), ridge(34)],
    priceLine: line(pts),
    trail: sinceTs === null ? '' : line(pts.filter(([, , ts]) => ts >= sinceTs)),
  };
}

function statCell(label: string, value: string, tone: keyof typeof TONE_FILL, x: number, y: number): string {
  const size = fitSize(value, 62, 400);
  return (
    `<text x="${x}" y="${y}" fill="${MUTED}" font-size="25" font-weight="500" letter-spacing="1.5">${esc(label.toUpperCase())}</text>` +
    `<text x="${x}" y="${y + 70}" fill="${TONE_FILL[tone]}" font-size="${size}" font-weight="700" style="font-variant-numeric:tabular-nums">${esc(value)}</text>`
  );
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

/** The standalone collector card SVG (1080×1350 or 1080×1920): preview parity and PNG export share it. */
export function buildCollectorCardSvg(deck: WrappedDeck, world: WorldData, fontCss = '', format: CardExportFormat = '4:5'): string {
  const W = COLLECTOR_CARD_WIDTH;
  const { H, box, titleY, shareY, traitsY, gridTop: gridTopFor, rowH } = layoutFor(format);
  const { AX, AY, AW, AH } = box;
  const holo = deck.cards[deck.cards.length - 1];
  const cardFill = holo.palette?.[2] ?? CARD_FILL;
  const frame = TIER_FRAME[deck.holoTier];
  const sinceTs = deck.kind === 'wallet' && holo.highlightSinceDate ? Date.parse(`${holo.highlightSinceDate}T00:00:00Z`) : null;
  const terrain = holo.showTerrain === false ? null : miniTerrain(world, holo.terrainDays ?? WRAPPED_YEAR_DAYS, Number.isFinite(sinceTs) ? sinceTs : null, box);
  const strataFill = ['#3b4a92', '#2b3577', '#1e2559'];
  const groundY = AY + AH - 64;
  const creature = placeArt(creatureKey(holo.creature ?? deck.personaId), 540, groundY + 6, 500, AH * 0.5);

  const edition = deck.packEdition.toUpperCase();
  const tierText = deck.holoTier;
  const pillW = tierText.length * (21 * 0.7 + 2) + 40;
  const pillX = 992 - pillW;
  const serial = `#${holo.serial}`;

  // The finale's title names the species (wallet) or the year's thesis (Solana).
  const title = holo.title;
  const titleSize = fitSize(title, 66, 860, -1);
  // One line under the title: the card's own sub line (the persona's share line on a wallet), never the title.
  const shareLine = [holo.heroSub, deck.shareLine].find((s) => !!s && s !== title) ?? '';
  const traits = (holo.traits ?? []).slice(0, 2);
  // A wallet card prints its four personal facts (top token, home DEX, swaps, best trade or their fallbacks).
  const stats = holo.stats.slice(0, 4);
  const gridTop = gridTopFor(traits.length > 0);
  const windowLine = `${deck.windowLabel} · last 12 months`;
  const footer = `Origins · ${COINGECKO_ATTRIBUTION_TEXT}${holo.source.includes('DeFiLlama') ? ' · DeFiLlama' : ''}`;
  const cellPad = (rowH - 118) / 2;

  // Foil: diagonal white bands across the art window, very low opacity.
  const stripes = [0, 1, 2, 3, 4, 5]
    .map((i) => `<rect x="${AX - 300 + i * 220}" y="${AY - 200}" width="${i % 2 ? 46 : 96}" height="${AH + 400}" fill="#fff" opacity="${i % 2 ? 0.05 : 0.07}" transform="rotate(24 ${AX + AW / 2} ${AY + AH / 2})"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">
  <defs>
    ${fontCss ? `<style>${fontCss}</style>` : ''}
    <linearGradient id="cc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#171147"/><stop offset=".6" stop-color="#244da8"/><stop offset="1" stop-color="#495a9e"/></linearGradient>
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
    ${terrain?.trail ? `<path d="${terrain.trail}" fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><path d="${terrain.trail}" fill="none" stroke="#f4b942" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    <path d="M${AX},${groundY - 6} C${AX + 260},${groundY - 26} ${AX + AW - 260},${groundY - 26} ${AX + AW},${groundY - 6} L${AX + AW},${AY + AH} L${AX},${AY + AH}Z" fill="#141640"/>
    <ellipse cx="540" cy="${groundY + 4}" rx="200" ry="16" fill="${INK}" opacity=".45"/>
    ${creature}
    ${stripes}
  </g>
  <rect x="${AX}" y="${AY}" width="${AW}" height="${AH}" rx="28" fill="none" stroke="${frame}" stroke-opacity=".7" stroke-width="3"/>

  <text x="540" y="${titleY}" text-anchor="middle" fill="${IVORY}" font-size="${titleSize}" font-weight="700" letter-spacing="-1">${esc(title)}</text>
  ${shareLine ? `<text x="540" y="${shareY}" text-anchor="middle" fill="${MUTED}" font-size="${fitSize(shareLine, 30, 860)}" font-weight="500" font-style="italic">${esc(shareLine)}</text>` : ''}
  ${traitChips(traits, traitsY)}

  <line x1="88" y1="${gridTop}" x2="992" y2="${gridTop}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="88" y1="${gridTop + rowH}" x2="992" y2="${gridTop + rowH}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="88" y1="${gridTop + rowH * 2}" x2="992" y2="${gridTop + rowH * 2}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  <line x1="540" y1="${gridTop}" x2="540" y2="${gridTop + rowH * 2}" stroke="${IVORY}" stroke-opacity=".22" stroke-width="1.5"/>
  ${stats
    .map((s, i) => statCell(s.label, s.value, s.tone ?? 'default', i % 2 ? 572 : 112, gridTop + cellPad + 38 + Math.floor(i / 2) * rowH))
    .join('')}

  <text x="540" y="${gridTop + rowH * 2 + 38}" text-anchor="middle" fill="${IVORY}" font-size="23" font-weight="700" letter-spacing="1.5" style="font-variant-numeric:tabular-nums">${esc(windowLine.toUpperCase())}</text>
  <text x="540" y="${gridTop + rowH * 2 + 66}" text-anchor="middle" fill="${MUTED}" font-size="21" font-weight="500">${esc(footer)}</text>
</svg>`;
}

/**
 * Rasterise the collector card to a PNG blob at exactly its format's size. Wrap it in a File for
 * `navigator.share({ files })`, or hand it to `downloadCollectorCard`.
 */
export async function renderCollectorCardBlob(deck: WrappedDeck, world: WorldData, format: CardExportFormat = '4:5'): Promise<Blob> {
  const { width, height } = COLLECTOR_CARD_SIZES[format];
  const svg = buildCollectorCardSvg(deck, world, await embeddedOutfitCss(), format);
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('The collector card image could not be drawn.'));
      img.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot export images.');
    ctx.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The collector card PNG could not be encoded.'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** The PNG's file name: `solana-wrapped-<address8|edition year>[-story].png`. */
export function collectorCardFileName(deck: WrappedDeck, format: CardExportFormat = '4:5'): string {
  const tag = deck.kind === 'wallet' ? deck.address?.slice(0, 8) ?? 'wallet' : deck.packEdition.slice(-4);
  return `solana-wrapped-${tag}${format === '9:16' ? '-story' : ''}.png`;
}

/** Render and download the collector card PNG. */
export async function downloadCollectorCard(deck: WrappedDeck, world: WorldData, format: CardExportFormat = '4:5'): Promise<void> {
  const blob = await renderCollectorCardBlob(deck, world, format);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = collectorCardFileName(deck, format);
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
