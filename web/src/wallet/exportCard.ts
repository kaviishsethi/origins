// Origins share-card export — Phase 3.
//
// Pure client-side SVG → PNG renderer. The SVG embeds the real master creature artwork from
// ART[personaId], the gecko mark, a mini-ground path sampled from the same world.daily data as the
// walk, and the Outfit font itself (WOFF2 inlined as data: URIs). Nothing external is referenced, so
// the rasterised PNG is never CORS-tainted and always renders in real Outfit when the font loaded.

import { ART, SHARED_DEFS } from '../art/registry.ts';
import { INK, NIGHT_PALETTE } from '../world/palettes.ts';
import { buildPriceSampler, computeLogBounds, fmtDateStr } from '../world/terrain.ts';
import type { WalletLife, WorldData } from '../../../shared/types.ts';
import { formatBestTradeBig } from './stops.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

const FONT = "Outfit, system-ui, -apple-system, 'Segoe UI', sans-serif";

function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const round = (n: number): string => n.toFixed(1);

/** Swimmers and fliers have their origin at the body centre (CHARACTER §2): float them, no ground shadow. */
const FLOATERS = new Set(['ancient-one', 'mayfly']);

function personaScale(id: string): number {
  if (id === 'grazer') return 1.1;
  if (id === 'mayfly') return 1.8;
  if (id === 'shellback') return 2.2;
  if (id === 'ancient-one') return 2.05;
  return 1.9;
}

interface MiniGround {
  sky: string;
  strata: string[];
  priceLine: string;
  trail: string;
}

function miniGround(world: WorldData, hatchTs: number, x: number, y: number, w: number, h: number): MiniGround {
  const daily = world.daily;
  if (daily.length === 0) return { sky: '', strata: [], priceLine: '', trail: '' };
  const firstTs = daily[0].ts;
  const lastTs = daily[daily.length - 1].ts;
  const { lo, hi } = computeLogBounds(daily);
  const priceAt = buildPriceSampler(daily);
  // Headroom: the SOL peak stays well below the Origins mark and the address (≥ 90px).
  const top = y + 92;
  const bottom = y + h - 24;
  const Y = (price: number) => bottom - ((Math.log(Math.max(1e-6, price)) - lo) / (hi - lo)) * (bottom - top);
  const X = (ts: number) => x + ((ts - firstTs) / Math.max(1, lastTs - firstTs)) * w;

  const N = 120;
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const ts = firstTs + ((lastTs - firstTs) * i) / N;
    pts.push([X(ts), Y(priceAt(ts)), ts]);
  }

  const ridge = (dy: number): string => {
    const line = pts.map(([px, py]) => `${round(px)},${round(py + dy)}`).join(' L');
    return `M${line} L${round(x + w)},${round(y + h)} L${round(x)},${round(y + h)}Z`;
  };
  const lineFor = (points: Array<[number, number, number]>): string =>
    points.length ? `M${points.map(([px, py]) => `${round(px)},${round(py)}`).join(' L')}` : '';
  const trailPts = pts.filter(([, , ts]) => ts >= hatchTs);

  return {
    sky: '',
    strata: [ridge(0), ridge(9), ridge(24)],
    priceLine: lineFor(pts),
    trail: lineFor(trailPts),
  };
}

// CoinGecko's Attribution Guide: the approved line plus where to find it, since a PNG cannot link.
const COINGECKO_FOOTER = `${COINGECKO_ATTRIBUTION_TEXT} · coingecko.com/en/api`;

function stat(label: string, value: string, cx: number, y: number): string {
  return (
    `<text x="${round(cx)}" y="${round(y)}" text-anchor="middle" fill="#c8c4de" font-size="29" font-weight="500">${esc(label)}</text>` +
    `<text x="${round(cx)}" y="${round(y + 74)}" text-anchor="middle" fill="#fff" font-size="54" font-weight="700">${esc(value)}</text>`
  );
}

/** The standalone 1080×1350 SVG string used both for preview parity and PNG export. */
export function buildShareCardSvg(life: WalletLife, world: WorldData, shareLine: string, fontCss = ''): string {
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const hatchTs = Date.parse(`${life.hatchDate}T00:00:00Z`);
  const personaId = life.persona.primary.id;
  const creature = ART[personaId];
  const mark = ART.mark;
  const mini = miniGround(world, hatchTs, 72, 70, 936, 270);
  const short = `${life.address.slice(0, 4)}…${life.address.slice(-4)}`;
  const hatched = life.hatchDate.slice(0, 4);
  const best = formatBestTradeBig(life.bestTrade);
  const scale = personaScale(personaId);
  const floating = FLOATERS.has(personaId);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">
  <defs>
    ${fontCss ? `<style>${fontCss}</style>` : ''}
    <linearGradient id="card-solana" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945ff"/><stop offset="1" stop-color="#14f195"/></linearGradient>
    <linearGradient id="card-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1050"/><stop offset=".62" stop-color="#2b5fd0"/><stop offset="1" stop-color="#5a6ab0"/></linearGradient>
    <radialGradient id="card-soft"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <clipPath id="card-mini-clip"><rect x="72" y="70" width="936" height="270" rx="34"/></clipPath>
    ${SHARED_DEFS}
  </defs>
  <rect width="${W}" height="${H}" fill="#06041a"/>
  <circle cx="540" cy="560" r="590" fill="url(#card-soft)" opacity=".11"/>
  <rect x="10" y="10" width="1060" height="1330" rx="62" fill="#1a1640" stroke="url(#card-solana)" stroke-width="10"/>

  <g clip-path="url(#card-mini-clip)">
    <rect x="72" y="70" width="936" height="270" fill="url(#card-sky)"/>
    <circle cx="790" cy="142" r="116" fill="url(#card-soft)" opacity=".32"/>
    ${mini.strata.map((d, i) => `<path d="${d}" fill="${NIGHT_PALETTE.ground[Math.min(i + 1, 4)]}" opacity="${i === 0 ? 1 : 0.92}"/>`).join('')}
    ${mini.priceLine ? `<path d="${mini.priceLine}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/>` : ''}
    ${mini.trail ? `<path d="${mini.trail}" fill="none" stroke="${INK}" stroke-opacity=".42" stroke-width="9" stroke-linejoin="round"/><path d="${mini.trail}" fill="none" stroke="#c4f07a" stroke-width="4" stroke-linejoin="round"/>` : ''}
  </g>
  <rect x="72" y="70" width="936" height="270" rx="34" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2"/>
  <g transform="translate(104 122) scale(.78)">${mark.body}</g>
  <text x="176" y="105" fill="#fff" font-size="29" font-weight="700">Origins</text>
  <text x="972" y="105" text-anchor="end" fill="#e6e2f4" font-size="22" font-weight="500">${esc(short)}</text>

  ${floating ? '' : `<ellipse cx="540" cy="614" rx="${round(92 * scale)}" ry="${round(12 * scale)}" fill="${INK}" opacity=".32"/>`}
  <g transform="translate(${personaId === 'mayfly' ? round(540 + 62 * scale) : 540} ${floating ? 540 : 610}) scale(${scale})">
    ${creature.body}
  </g>

  <text x="540" y="724" text-anchor="middle" fill="#fff" font-size="68" font-weight="700" letter-spacing="-1">${esc(life.persona.primary.name)}</text>
  <text x="540" y="778" text-anchor="middle" fill="#d8d4ea" font-size="31" font-weight="500">${esc(shareLine)}</text>

  ${stat('Hatched', hatched, 310, 890)}
  ${stat('Eras', String(life.erasSurvived.length), 770, 890)}
  ${stat('Fossils', String(life.graveyard.totalBuried), 310, 1066)}
  ${stat('Best', best, 770, 1066)}

  <text x="540" y="1230" text-anchor="middle" fill="#a9a6c0" font-size="22" font-weight="500">${esc(fmtDateStr(life.hatchDate))} to today</text>
  <text x="540" y="1268" text-anchor="middle" fill="#a9a6c0" font-size="22" font-weight="500">${esc(COINGECKO_FOOTER)}</text>
  <text x="540" y="1306" text-anchor="middle" fill="#f2f0fa" font-size="20" font-weight="500" opacity=".82">Origins: Solana, A Natural History</text>
</svg>`;
}

let outfitCss: Promise<string> | null = null;

/**
 * An SVG drawn through <img> cannot see the page's web fonts, so Outfit is inlined as data URLs.
 * Fetched once from the same Google Fonts stylesheet the page loads; on any failure the card falls
 * back to the system font rather than blocking the save.
 */
export function embeddedOutfitCss(): Promise<string> {
  outfitCss ??= (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const cssRes = await fetch('https://fonts.googleapis.com/css2?family=Outfit:wght@500;700&display=block', {
        signal: controller.signal,
      });
      if (!cssRes.ok) return '';
      const css = await cssRes.text();
      const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
      let out = css;
      for (const url of urls) {
        const fontRes = await fetch(url, { signal: controller.signal });
        if (!fontRes.ok) return '';
        const dataUrl = await blobToDataUrl(await fontRes.blob());
        out = out.split(url).join(dataUrl);
      }
      return out;
    } catch {
      return '';
    } finally {
      window.clearTimeout(timer);
    }
  })();
  const pending = outfitCss;
  // A failed fetch should be retried on the next save, not cached forever.
  void pending.then((css) => {
    if (!css && outfitCss === pending) outfitCss = null;
  });
  return pending;
}

/** Start the font download early (e.g. when the card appears) so saving is instant. */
export function prefetchShareFont(): void {
  void embeddedOutfitCss();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Font could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/** Rasterise the standalone card SVG to a PNG blob at exactly 1080×1350. */
export async function renderShareCardPng(life: WalletLife, world: WorldData, shareLine: string): Promise<Blob> {
  const svg = buildShareCardSvg(life, world, shareLine, await embeddedOutfitCss());
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('The share card image could not be drawn.'));
      img.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = SHARE_CARD_WIDTH;
    canvas.height = SHARE_CARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot export images.');
    ctx.drawImage(image, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The share card PNG could not be encoded.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** Render and download `origins-<persona>-<short-address>.png`. */
export async function downloadShareCard(life: WalletLife, world: WorldData, shareLine: string): Promise<void> {
  const blob = await renderShareCardPng(life, world, shareLine);
  const url = URL.createObjectURL(blob);
  try {
    const short = `${life.address.slice(0, 4)}${life.address.slice(-4)}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `origins-${life.persona.primary.id}-${short}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
