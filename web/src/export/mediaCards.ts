// Publication-ready 1200×675 PNG cards for the analytical views: the Extinction Lab's 5-DEX survival
// card and any era's Field Notes card.
//
// Same pipeline as the wallet share card (wallet/exportCard.ts): a standalone SVG with the Outfit
// WOFF2 inlined and the master art inlined from the registry, rasterised on a canvas. Nothing
// external is referenced, so the PNG never taints and always carries the CoinGecko credit line.

import { ART, SHARED_DEFS } from '../art/registry.ts';
import { INK, PALETTES } from '../world/palettes.ts';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';
import { fmtDateStr, fmtPct, fmtUsd } from '../world/terrain.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';
import { embeddedOutfitCss } from '../wallet/exportCard.ts';
import { downloadBlob } from '../lab/share.ts';
import { cohortWindow, margin, pct0, rankDexes } from '../lab/labData.ts';
import type { DetectedEra, ExtinctionLabData, WorldData } from '../../../shared/types.ts';

export const MEDIA_CARD_WIDTH = 1200;
export const MEDIA_CARD_HEIGHT = 675;

const W = MEDIA_CARD_WIDTH;
const H = MEDIA_CARD_HEIGHT;
const FONT = "Outfit, system-ui, -apple-system, 'Segoe UI', sans-serif";
// A PNG cannot link, so it carries the approved line plus where to find it.
const COINGECKO_FOOTER = `${COINGECKO_ATTRIBUTION_TEXT} · coingecko.com/en/api`;
const MINT = '#14f195';
const PAPER = '#f2f0fa';
const MUTE = '#b9b5d4';

const r1 = (n: number) => n.toFixed(1);

function esc(value: unknown): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Greedy word wrap by an Outfit width estimate (~0.54 em per glyph); the last line gets an ellipsis. */
function wrap(text: string, fontSize: number, maxWidth: number, maxLines: number): string[] {
  const perLine = Math.max(8, Math.floor(maxWidth / (fontSize * 0.54)));
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= perLine) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s,;:.]+\S*$/, '')}…`;
    return kept;
  }
  return lines;
}

function textLines(lines: string[], x: number, y: number, lh: number, attrs: string): string {
  return lines.map((l, i) => `<text x="${x}" y="${r1(y + i * lh)}" ${attrs}>${esc(l)}</text>`).join('');
}

function brand(title: string): string {
  return (
    // mark.svg's viewBox is 31 −54 53 35: scale .9 puts its box at x 72–120, centred on y 64.
    `<g transform="translate(44 96.9) scale(.9)">${ART.mark.body}</g>` +
    `<text x="132" y="74" fill="#fff" font-size="26" font-weight="700">${esc(title)}</text>`
  );
}

/** A low strata band along the card's foot, in a palette's own ground colours. */
function strataBand(ground: readonly string[], seed: number): string {
  const ridge = (base: number, amp: number) => {
    let d = `M0,${base}`;
    for (let x = 0; x <= W; x += 40) {
      const y = base + Math.sin((x + seed) / 97) * amp + Math.sin((x + seed * 3) / 41) * amp * 0.4;
      d += ` L${x},${r1(y)}`;
    }
    return `${d} L${W},${H} L0,${H}Z`;
  };
  return [ridge(610, 9), ridge(622, 7), ridge(640, 5)]
    .map((d, i) => `<path d="${d}" fill="${ground[Math.min(4, i + 2)]}"/>`)
    .join('');
}

function frame(bodySvg: string, fontCss: string, bg: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">
  <defs>
    ${fontCss ? `<style>${fontCss}</style>` : ''}
    <linearGradient id="mc-solana" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945ff"/><stop offset="1" stop-color="${MINT}"/></linearGradient>
    <radialGradient id="mc-soft"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <clipPath id="mc-card"><rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="40"/></clipPath>
    ${SHARED_DEFS}
  </defs>
  <rect width="${W}" height="${H}" fill="#06041a"/>
  <g clip-path="url(#mc-card)">
    <rect width="${W}" height="${H}" fill="${bg}"/>
    ${bodySvg}
  </g>
  <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="40" fill="none" stroke="url(#mc-solana)" stroke-width="6"/>
</svg>`;
}

function footer(right: string): string {
  return (
    `<text x="78" y="648" fill="#fff" font-size="19" font-weight="500" opacity=".92">${esc(COINGECKO_FOOTER)}</text>` +
    `<text x="${W - 78}" y="648" text-anchor="end" fill="#fff" font-size="19" font-weight="500" opacity=".82">${esc(right)}</text>`
  );
}

// ---------------------------------------------------------------------------------------------
// Extinction Lab: five DEX habitats ranked by Day-30 survival
// ---------------------------------------------------------------------------------------------

export function buildExtinctionLabSvg(lab: ExtinctionLabData, fontCss = ''): string {
  const pal = PALETTES.asteroid;
  const dexes = rankDexes(lab);
  const n = lab.totalSampledPools;
  const best = dexes[0];
  const worst = dexes[dexes.length - 1];
  // The card states the finding in one breath; the margins and counts are in the rows below.
  const head = wrap(
    best && worst
      ? `Of ${n} Solana launches, ${best.name} kept ${pct0(best.day30RatePct)} trading at day 30. ${worst.name} kept ${pct0(worst.day30RatePct)}.`
      : lab.headlineFinding,
    30,
    1040,
    2,
  );

  const labelX = 78;
  const trackX = 360;
  const trackW = 560;
  const rowY0 = 268;
  const rowH = 64;
  const X = (pct: number) => trackX + (Math.max(0, Math.min(100, pct)) / 100) * trackW;

  let rows = '';
  dexes.forEach((d, i) => {
    const y = rowY0 + i * rowH;
    const rate = d.day30RatePct;
    const m = d.day30MarginPct;
    rows +=
      `<text x="${labelX}" y="${y + 6}" fill="#fff" font-size="23" font-weight="700">${esc(d.name)}</text>` +
      `<text x="${labelX}" y="${y + 30}" fill="${MUTE}" font-size="16" font-weight="500">${esc(d.habitatLabel)} · n = ${d.sampleSize}</text>` +
      `<rect x="${trackX}" y="${y - 10}" width="${trackW}" height="26" rx="13" fill="#fff" opacity=".08"/>` +
      `<rect x="${trackX}" y="${y - 10}" width="${r1(X(rate) - trackX)}" height="26" rx="13" fill="${i === 0 ? MINT : '#7fe3c0'}" opacity="${i === 0 ? 1 : 0.78}"/>` +
      // ±95% margin: a translucent band with end ticks, centred on the rate.
      `<rect x="${r1(X(rate - m))}" y="${y - 16}" width="${r1(X(rate + m) - X(rate - m))}" height="38" rx="5" fill="#fff" opacity=".14"/>` +
      `<line x1="${r1(X(rate - m))}" x2="${r1(X(rate + m))}" y1="${y + 3}" y2="${y + 3}" stroke="#fff" stroke-opacity=".8" stroke-width="2"/>` +
      `<line x1="${r1(X(rate - m))}" x2="${r1(X(rate - m))}" y1="${y - 5}" y2="${y + 11}" stroke="#fff" stroke-opacity=".8" stroke-width="2"/>` +
      `<line x1="${r1(X(rate + m))}" x2="${r1(X(rate + m))}" y1="${y - 5}" y2="${y + 11}" stroke="#fff" stroke-opacity=".8" stroke-width="2"/>` +
      `<text x="${trackX + trackW + 22}" y="${y + 11}" fill="#fff" font-size="27" font-weight="700">${pct0(rate)}</text>` +
      `<text x="${trackX + trackW + 88}" y="${y + 10}" fill="${MUTE}" font-size="17" font-weight="500">${margin(m)}</text>` +
      `<text x="${W - 78}" y="${y + 11}" text-anchor="end" fill="#ffd27a" font-size="27" font-weight="700">${pct0(d.todayRatePct)}</text>`;
  });

  const axisY = rowY0 + dexes.length * rowH - 22;
  const ticks = [0, 50, 100]
    .map(
      (t) =>
        `<line x1="${r1(X(t))}" x2="${r1(X(t))}" y1="${rowY0 - 34}" y2="${axisY - 8}" stroke="#fff" stroke-opacity=".12" stroke-dasharray="3 6"/>` +
        `<text x="${r1(X(t))}" y="${axisY + 10}" text-anchor="middle" fill="${MUTE}" font-size="15" font-weight="500">${t}%</text>`,
    )
    .join('');

  const body = `
    <circle cx="1040" cy="40" r="300" fill="url(#mc-soft)" opacity=".07"/>
    ${strataBand(pal.ground, 13)}
    ${brand('Origins · Solana Extinction Lab')}
    <text x="${W - 78}" y="74" text-anchor="end" fill="${MUTE}" font-size="18" font-weight="500">Launched ${esc(cohortWindow(lab))} · n = ${n}</text>
    ${textLines(head, 78, 140, 40, `fill="#fff" font-size="30" font-weight="700"`)}
    <text x="${trackX}" y="${rowY0 - 42}" fill="${MUTE}" font-size="16" font-weight="600" letter-spacing="1.5">STILL TRADING AT DAY 30 · ±95% MARGIN</text>
    <text x="${W - 78}" y="${rowY0 - 42}" text-anchor="end" fill="${MUTE}" font-size="16" font-weight="600" letter-spacing="1.5">ALIVE TODAY</text>
    ${ticks}
    ${rows}
    ${footer('Origins: Solana, A Natural History')}`;
  return frame(body, fontCss, '#15122a');
}

// ---------------------------------------------------------------------------------------------
// Era Field Notes: the chapter's own sky and strata, its ground, hero stat and four metrics
// ---------------------------------------------------------------------------------------------

/** The era's real SOL ground, log-scaled inside its own box. Empty for the pre-market Hadean. */
export function eraGround(era: DetectedEra, world: WorldData, x: number, y: number, w: number, h: number): { ridge: string[]; line: string } {
  if (era.startIndex < 0 || era.endIndex < era.startIndex) return { ridge: [], line: '' };
  const days = world.daily.slice(era.startIndex, era.endIndex + 1).filter((d) => d.price > 0);
  if (days.length < 2) return { ridge: [], line: '' };
  const logs = days.map((d) => Math.log(d.price));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  const span = Math.max(0.05, hi - lo);
  const top = y + h * 0.18;
  const bottom = y + h * 0.7;
  const step = Math.max(1, Math.floor(days.length / 140));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < days.length; i += step) pts.push([x + (i / (days.length - 1)) * w, bottom - ((logs[i] - lo) / span) * (bottom - top)]);
  pts.push([x + w, bottom - ((logs[logs.length - 1] - lo) / span) * (bottom - top)]);
  const path = (dy: number) => `M${pts.map(([px, py]) => `${r1(px)},${r1(py + dy)}`).join(' L')} L${x + w},${y + h} L${x},${y + h}Z`;
  return {
    ridge: [path(0), path(10), path(34), path(74)],
    line: `M${pts.map(([px, py]) => `${r1(px)},${r1(py)}`).join(' L')}`,
  };
}

function metric(label: string, value: string, x: number, y: number): string {
  return (
    `<text x="${x}" y="${y}" fill="${MUTE}" font-size="17" font-weight="600" letter-spacing="1.2">${esc(label.toUpperCase())}</text>` +
    `<text x="${x}" y="${y + 40}" fill="#fff" font-size="34" font-weight="700">${esc(value)}</text>`
  );
}

export function buildEraFieldNotesSvg(era: DetectedEra, world: WorldData, fontCss = ''): string {
  const pal = PALETTES[era.id];
  const meta = ERA_CRYPTO_META[era.id];
  const f = era.fieldNotes;
  const premarket = era.startIndex < 0;
  const gx = 48;
  const gy = 112;
  const gw = 560;
  const gh = 450;
  const g = eraGround(era, world, gx, gy, gw, gh);

  const groundSvg = g.ridge.length
    ? g.ridge.map((d, i) => `<path d="${d}" fill="${pal.ground[Math.min(4, i + (i === 0 ? 0 : 1))]}"/>`).join('') +
      `<path d="${g.line}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linejoin="round"/>`
    : // Pre-market: a molten sea, no price yet.
      `<path d="M${gx},${gy + gh * 0.62} Q${gx + gw * 0.5},${gy + gh * 0.52} ${gx + gw},${gy + gh * 0.64} L${gx + gw},${gy + gh} L${gx},${gy + gh}Z" fill="${pal.ground[1]}"/>` +
      `<path d="M${gx},${gy + gh * 0.72} Q${gx + gw * 0.5},${gy + gh * 0.66} ${gx + gw},${gy + gh * 0.74} L${gx + gw},${gy + gh} L${gx},${gy + gh}Z" fill="${pal.ground[3]}"/>`;

  const rx = 664;
  // Right column, top to bottom on a fixed rhythm: market phase, era name (1–2 lines), regime, hero
  // stat, then the 2×2 metrics, which always sit above the footer rule at y 602.
  const name = wrap(era.earthEra, 54, 470, 2);
  const nameEnd = 200 + (name.length - 1) * 58;
  const heroY = nameEnd + (name.length > 1 ? 34 : 44);
  const dates = `${fmtDateStr(era.startDate)} – ${fmtDateStr(era.endDate)}`;
  const vol = `${Math.round(f.volatility30dAvg * 100)}%`;

  const body = `
    <defs>
      <linearGradient id="mc-era-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${pal.sky[0]}"/><stop offset=".6" stop-color="${pal.sky[1]}"/><stop offset="1" stop-color="${pal.sky[2]}"/>
      </linearGradient>
      <radialGradient id="mc-era-glow"><stop offset="0" stop-color="${pal.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>
      <clipPath id="mc-era-clip"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="30"/></clipPath>
    </defs>
    <circle cx="1100" cy="60" r="320" fill="url(#mc-soft)" opacity=".06"/>
    <g clip-path="url(#mc-era-clip)">
      <rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="url(#mc-era-sky)"/>
      <ellipse cx="${gx + gw * 0.72}" cy="${gy + gh * 0.5}" rx="${gw * 0.5}" ry="${gh * 0.22}" fill="url(#mc-era-glow)"/>
      ${groundSvg}
    </g>
    <rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="30" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
    <rect x="${gx + 18}" y="${gy + 18}" width="${Math.min(gw - 36, meta.badge.length * 12 + 40)}" height="36" rx="18" fill="${INK}" opacity=".72"/>
    <text x="${gx + 38}" y="${gy + 42}" fill="#fff" font-size="16" font-weight="700" letter-spacing="1.5">${esc(meta.badge)}</text>
    ${brand('Origins · Field Notes')}
    <text x="${W - 78}" y="74" text-anchor="end" fill="${MUTE}" font-size="18" font-weight="500">${esc(dates)}</text>
    <text x="${rx}" y="150" fill="${MINT}" font-size="19" font-weight="700" letter-spacing="1.6">${esc(meta.marketName.toUpperCase())}</text>
    ${textLines(name, rx, 200, 58, `fill="#fff" font-size="54" font-weight="700" letter-spacing="-1"`)}
    <text x="${rx}" y="${heroY}" fill="${MUTE}" font-size="19" font-weight="500">${esc(era.regime)} · ${f.days} days</text>
    <text x="${rx}" y="${heroY + 54}" fill="#fff" font-size="50" font-weight="700">${esc(f.heroStat.value)}</text>
    <text x="${rx}" y="${heroY + 84}" fill="${MUTE}" font-size="18" font-weight="500">${esc(f.heroStat.label)}</text>
    ${metric('Return', premarket ? '—' : fmtPct(f.returnPct), rx, 434)}
    ${metric('Max drawdown', premarket ? '—' : `−${f.maxDrawdownPct.toFixed(1)}%`, rx + 250, 434)}
    ${metric('Duration', `${f.days} days`, rx, 516)}
    ${metric('30-day volatility', premarket ? '—' : vol, rx + 250, 516)}
    <line x1="48" x2="${W - 48}" y1="602" y2="602" stroke="#fff" stroke-opacity=".1"/>
    ${footer(premarket ? 'Origins: Solana, A Natural History' : `SOL ${fmtUsd(f.startPrice)} → ${fmtUsd(f.endPrice)}`)}`;
  return frame(body, fontCss, '#15122a');
}

// ---------------------------------------------------------------------------------------------
// Rasterise + download
// ---------------------------------------------------------------------------------------------

async function svgToPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('The card image could not be drawn.'));
      im.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot export images.');
    ctx.drawImage(img, 0, 0, W, H);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The PNG could not be encoded.'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderExtinctionLabPng(lab: ExtinctionLabData): Promise<Blob> {
  return svgToPng(buildExtinctionLabSvg(lab, await embeddedOutfitCss()));
}

export async function renderEraFieldNotesPng(era: DetectedEra, world: WorldData): Promise<Blob> {
  return svgToPng(buildEraFieldNotesSvg(era, world, await embeddedOutfitCss()));
}

/** Download `origins-extinction-lab-<cohort end>.png`. */
export async function exportExtinctionLabPng(lab: ExtinctionLabData): Promise<void> {
  downloadBlob(await renderExtinctionLabPng(lab), `origins-extinction-lab-${lab.cohortLaunchedTo}.png`);
}

/** Download `origins-era-<id>.png`. */
export async function exportEraFieldNotesPng(era: DetectedEra, world: WorldData): Promise<void> {
  downloadBlob(await renderEraFieldNotesPng(era, world), `origins-era-${era.id}.png`);
}
