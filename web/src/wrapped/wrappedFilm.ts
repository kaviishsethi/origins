import type { WorldData } from '../../../shared/types.ts';
import { ART, type ArtKey } from '../art/registry.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../components/Attribution.tsx';
import { FilmAudio } from '../short/engine/audio.ts';
import type { FilmDefinition } from '../short/engine/types.ts';
import { buildPriceSampler, computeLogBounds, priceToY } from '../world/terrain.ts';
import { COLLECTOR_CARD_SIZES, collectorCardFileName, sanitizeDeckForExport, type CardExportFormat, type CollectorPrivacy } from './exportCollectorCard.ts';
import { PALETTES, wrappedYearDaily, type CardPalette, type WrappedCard, type WrappedDeck, type WrappedStat } from './wrappedDeck.ts';
import { buildJourneyStops, type JourneySoundCue } from './wrappedJourney.ts';

export interface WrappedFilmExportOptions {
  format?: CardExportFormat;
  palette?: CardPalette;
  privacy?: CollectorPrivacy;
  onProgress?: (progress: number, label: string) => void;
}

export interface FilmFormatInfo {
  mimeType: string;
  ext: 'mp4' | 'webm';
}

export interface WrappedFilmHandle {
  cancel: () => void;
  done: Promise<(FilmFormatInfo & { blob: Blob; filename: string }) | null>;
}

const IVORY = '#f4f1ea';
const MUTED = '#c4bfd3';
const INK = '#100d24';
const GOLD = '#f4b942';
const FONT = 'Outfit, system-ui, sans-serif';
const INTRO = 2;
const FINALE = 3.2;
const TAU = Math.PI * 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;

const FILM_FORMATS: readonly FilmFormatInfo[] = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
  { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
  { mimeType: 'video/mp4', ext: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
  { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
  { mimeType: 'video/webm', ext: 'webm' },
];

export function preferredFilmFormat(): FilmFormatInfo | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
  return FILM_FORMATS.find(({ mimeType }) => MediaRecorder.isTypeSupported(mimeType)) ?? null;
}

export function canExportFilm(): boolean {
  return preferredFilmFormat() !== null;
}

const audioGlobals = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };

function canCaptureFilm(): boolean {
  return (typeof AudioContext === 'function' || typeof audioGlobals.webkitAudioContext === 'function')
    && typeof MediaStream !== 'undefined'
    && typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

export function canExportWrappedFilm(): boolean {
  return canCaptureFilm() && canExportFilm();
}

function createFilmAudio(): FilmAudio {
  if (typeof AudioContext === 'function') return new FilmAudio(true);

  // The shared FilmAudio constructor reads the standard name synchronously.
  const webkitAudioContext = audioGlobals.webkitAudioContext;
  if (typeof webkitAudioContext !== 'function') throw new Error('This browser cannot record Wrapped films with audio.');
  const previous = Object.getOwnPropertyDescriptor(audioGlobals, 'AudioContext');
  Object.defineProperty(audioGlobals, 'AudioContext', { configurable: true, value: webkitAudioContext });
  try {
    return new FilmAudio(true);
  } finally {
    if (previous) Object.defineProperty(audioGlobals, 'AudioContext', previous);
    else Reflect.deleteProperty(audioGlobals, 'AudioContext');
  }
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, max: number, color = IVORY, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const width = ctx.measureText(value).width;
  if (width > max) ctx.font = `${weight} ${size * max / width}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function wrapHeadline(ctx: CanvasRenderingContext2D, value: string, size: number, max: number): string[] {
  ctx.font = `750 ${size}px ${FONT}`;
  const words = value.split(' ');
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    const line = lines[last] ? `${lines[last]} ${word}` : word;
    if (last === 1 || !lines[last] || ctx.measureText(line).width <= max) lines[last] = line;
    else lines.push(word);
  }
  return lines;
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

async function imageOf(key: ArtKey): Promise<HTMLImageElement> {
  const { viewBox, body } = ART[key];
  const [, , width, height] = viewBox.split(/[\s,]+/).map(Number);
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${body}</svg>`,
  );
  await image.decode();
  return image;
}

function drawArt(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

function drawStats(ctx: CanvasRenderingContext2D, stats: WrappedStat[], x: number, y: number, width: number, cols: number, accent: string, scale: number) {
  const cell = width / cols;
  const gap = 17 * scale;
  stats.slice(0, 4).forEach((stat, i) => {
    const left = x + i % cols * cell;
    const top = y + Math.floor(i / cols) * 83 * scale;
    ctx.fillStyle = '#ffffff40';
    ctx.fillRect(left, top, cell - gap, scale);
    text(ctx, stat.label.toUpperCase(), left, top + 21 * scale, 15 * scale, cell - gap, MUTED, 600);
    const color = stat.tone === 'down' ? '#f07167' : stat.tone === 'up' ? '#4fd1a5' : stat.tone === 'accent' ? accent : IVORY;
    text(ctx, stat.value, left, top + 54 * scale, 31 * scale, cell - gap, color);
  });
}

function countHero(card: WrappedCard, progress: number): string {
  if (!card.countUp || progress >= 1) return card.heroValue;
  const { prefix = '', value, suffix = '', decimals = 0 } = card.countUp;
  const counted = (value * ease(progress)).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${prefix}${counted}${suffix}`;
}

function drawGraphic(ctx: CanvasRenderingContext2D, card: WrappedCard, x: number, top: number, width: number, height: number, progress: number, accent: string, mid: string) {
  const bottom = top + height;
  const bars = card.rhythm?.map((bar) => bar.value) ?? card.clockHours
    ?? card.bars?.map((bar) => bar.pct) ?? card.podium?.map((item) => item.pct);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, top, width * ease(progress), height + 4);
  ctx.clip();
  for (const row of [0, .5, 1]) {
    ctx.fillStyle = '#ffffff24';
    ctx.fillRect(x, top + height * row, width, 1);
  }
  const chart = card.chart;
  if (chart?.points.length && chart.yMax > chart.yMin && chart.yMaxLabel) {
    const step = width / Math.max(1, chart.points.length - 1);
    const points = chart.points.map((point, i) => [x + i * step, bottom - clamp((point.value - chart.yMin) / (chart.yMax - chart.yMin)) * height * .96]);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    if (chart.kind === 'spikes') {
      ctx.fillStyle = accent;
      points.forEach(([px, y]) => ctx.fillRect(px, y, Math.max(2, step * .62), bottom - y));
    } else {
      const trail = new Path2D();
      const [x0, y0] = points[0];
      trail.moveTo(x0, y0);
      points.slice(1).forEach(([px, y]) => trail.lineTo(px, y));
      ctx.stroke(trail);
      trail.lineTo(points[points.length - 1][0], bottom);
      trail.lineTo(x0, bottom);
      trail.closePath();
      const opacity = ctx.globalAlpha;
      ctx.globalAlpha = opacity * .22;
      ctx.fillStyle = accent;
      ctx.fill(trail);
      ctx.globalAlpha = opacity;
      chart.pins.forEach(({ index }) => {
        const point = points[index];
        if (point) circle(ctx, point[0], point[1], 6, IVORY);
      });
    }
  } else if (bars?.length) {
    const peak = Math.max(1, ...bars.map(Math.abs));
    const negative = bars.some((value) => value < 0);
    const baseline = negative ? top + height / 2 : bottom;
    const step = width / bars.length;
    const barWidth = Math.min(step * .68, width * .14);
    bars.forEach((value, i) => {
      const size = (value / peak) * height * (negative ? .46 : .94);
      ctx.fillStyle = value < 0 ? '#f07167' : i % 2 ? mid : accent;
      ctx.fillRect(x + i * step + (step - barWidth) / 2, baseline - Math.max(0, size), barWidth, Math.abs(size));
    });
  }
  ctx.restore();

  if (card.ringCompare || card.firstSwapVisual) {
    const r = Math.min(height * .42, width * .2);
    const cx = x + width / 2;
    const cy = top + height / 2;
    const swap = card.firstSwapVisual;
    const ring = card.ringCompare;
    const turn = swap
      ? (swap.hourUtc * 60 + swap.minuteUtc) / (24 * 60)
      : ring ? parseFloat(ring.innerValue.replace('~', '')) / (1000 * parseFloat(ring.outerValue)) : 0;
    ctx.lineWidth = r * .085;
    for (const [radius, fraction, color] of [[r, 1, mid], [r * .72, clamp(turn), accent]] as const) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.arc(cx, cy, radius, -TAU / 4, -TAU / 4 + TAU * fraction * ease(progress));
      ctx.stroke();
    }
    if (ring) text(ctx, ring.outerValue, cx + r * 1.3, cy + 8, r * .38, width * .2, mid);
    if (swap) text(ctx, swap.symbol, cx + r * 1.3, cy + 8, r * .38, width * .2, accent);
  }
}

const CUE_NOTES: Record<JourneySoundCue, readonly number[]> = {
  card: [392], rare: [523.25, 783.99], hatch: [261.63, 523.25, 659.25],
  summit: [523.25, 659.25, 783.99, 1046.5], impact: [64, 38],
  alpenglow: [880, 1318.5], holo: [523.25, 659.25, 783.99, 987.77, 1174.66],
};

function makeFilm(deck: WrappedDeck, world: WorldData, w: number, h: number, mark: HTMLImageElement, creature: HTMLImageElement, palette?: CardPalette): FilmDefinition {
  const stops = buildJourneyStops(deck, world);
  const daily = wrappedYearDaily(world);
  const sample = buildPriceSampler(daily);
  const { lo, hi } = computeLogBounds(daily);
  const start = daily[0]?.ts ?? 0;
  const end = daily.at(-1)?.ts ?? start;
  const moments = deck.cards.slice(0, -1);
  const finale = deck.cards[deck.cards.length - 1];
  const introLength = moments.length ? INTRO : 4;
  const beat = moments.length ? Math.min(2.4, Math.max(1.65, (19.6 - INTRO - FINALE) / moments.length)) : 0;
  const revealAt = introLength + moments.length * beat;
  const durationSec = revealAt + FINALE;
  const cues = moments.map((_, i) => ({ time: introLength + i * beat + .06, cue: stops[i].soundCue }));
  cues.push({ time: revealAt + .56, cue: 'holo' });
  const paletteAt = (card?: WrappedCard): CardPalette => palette ?? card?.palette ?? PALETTES.finale;
  const wide = w > h;
  const unit = Math.min(w / 820, h / 960);
  const margin = w * (wide ? .07 : .082);
  const content = w - margin * 2;
  const ridgeWidth = wide ? w * .52 : w;
  const ridgeX = w - ridgeWidth;
  const ridgeTop = wide ? h * .51 : h * .78;
  const ridgeBottom = h * .91;
  const ridgeY = (frac: number) => priceToY(sample(start + (end - start) * frac), lo, hi, ridgeTop, ridgeBottom);

  function background(ctx: CanvasRenderingContext2D, colors: CardPalette, alpha: number) {
    const g = ctx.createLinearGradient(0, h, w, 0);
    g.addColorStop(0, colors[2]);
    g.addColorStop(.56, INK);
    g.addColorStop(1, colors[1]);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  function ridge(ctx: CanvasRenderingContext2D, colors: CardPalette, frac: number, reveal: number, from: number) {
    const atX = (f: number) => ridgeX + ridgeWidth * (.055 + .89 * f);
    const path = (from: number, to: number, offset = 0) => {
      const curve = new Path2D();
      for (let i = 0; i <= 112; i++) {
        const f = from + (to - from) * i / 112;
        const x = atX(f), y = ridgeY(f) + offset;
        if (i === 0) curve.moveTo(x, y);
        else curve.lineTo(x, y);
      }
      return curve;
    };
    const trace = path(0, reveal);
    for (const [offset, color, opacity] of [[0, colors[1], .25], [26, colors[0], .17], [54, colors[2], .68]] as const) {
      const fill = path(0, reveal, offset);
      fill.lineTo(atX(reveal), h);
      fill.lineTo(atX(0), h);
      fill.closePath();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ctx.fill(fill);
    }
    ctx.globalAlpha = .64;
    ctx.strokeStyle = colors[1];
    ctx.lineWidth = 2 * unit;
    ctx.stroke(trace);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colors[0];
    ctx.lineWidth = 4 * unit;
    ctx.lineCap = 'round';
    ctx.stroke(path(from, frac));
    const dotX = atX(frac), dotY = ridgeY(frac);
    ctx.shadowColor = colors[0];
    ctx.shadowBlur = 22 * unit;
    circle(ctx, dotX, dotY, 7 * unit, colors[0]);
    ctx.shadowBlur = 0;
    circle(ctx, dotX, dotY, 3 * unit, IVORY);
  }

  function renderFrame(ctx: CanvasRenderingContext2D, t: number) {
    const index = t < introLength || !moments.length ? -1 : Math.min(moments.length - 1, Math.floor((t - introLength) / beat));
    const current = moments[index];
    const progress = index < 0 ? 0 : clamp((t - introLength - index * beat) / beat);
    const previous = moments[index - 1];
    const ending = t >= revealAt;
    const colors = paletteAt(ending ? finale : current);
    const [accent, mid, deep] = colors;
    const transition = ending ? t - revealAt : index >= 0 ? progress * beat : .35;
    background(ctx, paletteAt(ending ? current : previous), 1);
    background(ctx, colors, ease(transition / .36));
    ctx.textAlign = 'left';

    if (ending) {
      const phase = (t - revealAt) / FINALE;
      const show = ease((phase - .13) / .24);
      const cx = wide ? w * .71 : w / 2;
      const cy = h * (wide ? .50 : .31);
      const radius = Math.min(w, h) * (.32 + phase * .12);
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      halo.addColorStop(0, accent);
      halo.addColorStop(.63, mid);
      halo.addColorStop(1, deep);
      ctx.globalAlpha = (Math.sin(clamp(phase * 2.4) * Math.PI) * .61 + .24) * (1 - show * .1);
      circle(ctx, cx, cy, radius, halo);
      ctx.globalAlpha = show;
      const inset = 24 * unit;
      ctx.beginPath();
      ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, 28 * unit);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
      const foilPosition = (phase * 2.2 - .35) * w;
      const foil = ctx.createLinearGradient(foilPosition - w * .25, h, foilPosition + w * .4, 0);
      foil.addColorStop(0, '#ffffff00');
      foil.addColorStop(.48, '#ffffff00');
      foil.addColorStop(.55, '#ffffff42');
      foil.addColorStop(.65, '#ffffff00');
      foil.addColorStop(1, '#ffffff00');
      const artWidth = wide ? w * .42 : w * .77;
      const artHeight = h * (wide ? .63 : .34);
      drawArt(ctx, creature, cx - artWidth / 2, cy - artHeight / 2, artWidth, artHeight);
      ctx.fillStyle = foil;
      ctx.fill();
      const titleX = wide ? margin : w / 2;
      const titleWidth = wide ? w * .43 : content;
      ctx.textAlign = wide ? 'left' : 'center';
      text(ctx, deck.holoTier, titleX, h * (wide ? .22 : .52), 24 * unit, titleWidth, accent, 800);
      text(ctx, finale.title, titleX, h * (wide ? .30 : .57), 40 * unit, titleWidth);
      text(ctx, finale.heroValue, titleX, h * (wide ? .44 : .69), Math.min(113 * unit, h * .105), titleWidth, GOLD, 800);
      text(ctx, finale.heroSub, titleX, h * (wide ? .49 : .74), 27 * unit, titleWidth, MUTED, 600);
      ctx.textAlign = 'left';
      drawStats(ctx, finale.stats, margin, h * (wide ? .58 : .80), wide ? w * .39 : content,
        wide || h / w > 1.55 ? 2 : 4, accent, unit);
      text(ctx, COINGECKO_ATTRIBUTION_TEXT, margin, h - 60 * unit, 16 * unit, content, MUTED, 600);
      ctx.globalAlpha = 1;
      return;
    }

    if (!current) {
      const reveal = ease(t / (introLength * .92));
      ridge(ctx, colors, 0, reveal, 0);
      const cx = wide ? margin + content * .38 : w / 2;
      const titleWidth = wide ? content * .74 : content;
      drawArt(ctx, mark, cx - 52 * unit, h * .23, 104 * unit, 104 * unit);
      ctx.textAlign = 'center';
      text(ctx, 'ORIGINS', cx, h * .23 + 134 * unit, 23 * unit, titleWidth, accent, 800);
      const lines = wrapHeadline(ctx, deck.packTitle, 85 * unit, titleWidth);
      lines.forEach((line, i) => text(ctx, line, cx, h * (wide ? .46 : .49) + i * 82 * unit, 85 * unit, titleWidth));
      text(ctx, deck.packEdition.slice(-4), cx, h * (wide ? .59 : .65), 40 * unit, titleWidth, mid, 600);
      return;
    }

    const stop = stops[index];
    const from = stops[index - 1]?.frac ?? 0;
    const frac = from + (stop.frac - from) * ease(progress * 1.2);
    ridge(ctx, colors, frac, 1, from);
    ctx.textAlign = 'right';
    text(ctx, stop.label, w - margin, h - 51 * unit, 17 * unit, content, MUTED, 600);
    ctx.textAlign = 'left';
    const visibility = Math.min(ease(progress / .24), ease((1 - progress) / .12));
    ctx.globalAlpha = visibility;
    const width = wide ? w * .46 : content;
    const visualX = wide ? w * .56 : margin;
    const visualY = wide ? h * .25 : h * .48;
    const visualW = wide ? w * .36 : width;
    const visualH = h * (wide ? .21 : .15);
    text(ctx, current.kicker ?? stop.label.toUpperCase(), margin, h * .14, 21 * unit, width, accent, 800);
    const lines = wrapHeadline(ctx, current.title, 60 * unit, width);
    lines.forEach((line, i) => text(ctx, line, margin, h * .21 + i * 54 * unit, 60 * unit, width));
    const heroY = wide ? h * .44 : h * .38;
    text(ctx, countHero(current, progress * 1.8), margin, heroY, 104 * unit, width, accent, 800);
    text(ctx, current.heroSub, margin, heroY + 43 * unit, 27 * unit, width, IVORY, 600);
    if (current.chart?.yMaxLabel || current.bars?.length || current.rhythm?.length || current.podium?.length
      || current.clockHours?.length || current.ringCompare || current.firstSwapVisual) {
      drawGraphic(ctx, current, visualX, visualY, visualW, visualH, progress * 1.7, accent, mid);
    }
    drawStats(ctx, current.stats, margin, h * (wide ? .58 : .675), width, wide ? 2 : 4, accent, unit);
    ctx.globalAlpha = 1;
  }

  function scheduleAudio(audio: FilmAudio, prevT: number, nextT: number) {
    const session = audio.session;
    if (!session) return;
    const { out } = session;
    const pulse = .42;
    const bass = [65.41, 55, 43.65, 49];
    const notes = [261.63, 392, 329.63, 523.25, 293.66, 440, 349.23, 587.33];
    for (let i = Math.max(0, Math.ceil(prevT / pulse)); i * pulse < Math.min(nextT, durationSec - .35); i++) {
      const at = session.at(i * pulse);
      if (i % 2 === 0) audio.tone(out, bass[Math.floor(i / 8) % bass.length], at, .19, .62);
      audio.tone(out, notes[i % notes.length], at, i % 4 === 0 ? .085 : .042, .68, 'triangle');
      if (i % 2 === 1) audio.burst(out, at, .095, .045, 2400, .85, 1000, (i % 7) / 7);
    }
    if (prevT <= revealAt && revealAt < nextT) {
      audio.burst(out, session.at(revealAt), .6, .11, 190, 2, 2500);
    }
    for (const { time, cue } of cues) {
      if (time < prevT || time >= nextT) continue;
      CUE_NOTES[cue].forEach((hz, i) => audio.tone(out, hz, session.at(time + i * .085), i ? .095 : .14, cue === 'card' ? .18 : .86));
      if (cue === 'impact') audio.burst(out, session.at(time), .46, .16, 320, 1.1, 81);
    }
  }
  return {
    id: 'wrapped', title: deck.packTitle, durationSec,
    acts: [{ start: 0, title: 'Origins' }, { start: revealAt, title: finale.title }],
    renderFrame, scheduleAudio, exportFilename: 'solana-wrapped',
    inspectContent: null, attribution: COINGECKO_ATTRIBUTION_TEXT,
  };
}

export function exportWrappedFilm(deck: WrappedDeck, world: WorldData, options: WrappedFilmExportOptions = {}): WrappedFilmHandle {
  let cancelled = false;
  let signalCancel: () => void = () => {};
  let signalHidden: () => void = () => {};
  const hiddenError = () => new Error('Keep this tab visible while recording your film.');
  const cancellation = new Promise<null>((resolve, reject) => {
    signalCancel = () => resolve(null);
    signalHidden = () => reject(hiddenError());
  });
  const onVisibilityChange = () => {
    if (document.hidden) signalHidden();
  };

  const done = (async () => {
    const encoding = preferredFilmFormat();
    if (!canCaptureFilm() || !encoding) throw new Error('This browser cannot record Wrapped films with audio.');
    if (!deck.cards.length) throw new Error('There are no Wrapped cards to export.');
    if (document.hidden) throw hiddenError();
    const { format = '9:16', palette, privacy, onProgress } = options;
    const { width, height } = COLLECTOR_CARD_SIZES[format];
    const safe = sanitizeDeckForExport(deck, privacy);
    const card = safe.cards[safe.cards.length - 1];
    const key = card.creature ?? safe.personaId;
    const artKey = key && Object.hasOwn(ART, key) ? key as ArtKey : 'cheer';
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('This browser cannot render a Wrapped film.');

    let audio: FilmAudio | undefined;
    let recorder: MediaRecorder | undefined;
    let capture: MediaStream | undefined;
    let frame = 0;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.resolve();
      if (cancelled) return null;
      if (document.hidden) throw hiddenError();
      document.addEventListener('visibilitychange', onVisibilityChange);
      onProgress?.(0, 'Preparing Wrapped film');
      if (cancelled) return null;
      audio = createFilmAudio();
      const stage = audio;
      const startup = Promise.all([
        imageOf('mark'), imageOf(artKey), audio.resume(),
        document.fonts.load('750 64px Outfit').catch(() => []),
      ]);
      const ready = await Promise.race([startup, cancellation, new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('The Wrapped film could not initialize.')), 6000);
      })]);
      clearTimeout(timeout);
      if (!ready || cancelled) return null;
      if (document.hidden) throw hiddenError();

      const film = makeFilm(safe, world, width, height, ready[0], ready[1], palette);
      const state = { exporting: true };
      film.renderFrame(ctx, 0, state);
      const stream = capture = canvas.captureStream(30);
      stage.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      const record = recorder = new MediaRecorder(stream, {
        mimeType: encoding.mimeType, videoBitsPerSecond: 2_000_000, audioBitsPerSecond: 128_000,
      });
      const chunks: Blob[] = [];
      const recorded = new Promise<Blob>((resolve, reject) => {
        record.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
        record.onstop = () => resolve(new Blob(chunks, { type: record.mimeType || encoding.mimeType }));
        record.onerror = () => reject(new Error('The browser could not encode the Wrapped film.'));
      });
      record.start(250);
      const started = performance.now();
      let lastProgress = -1;
      const playback = new Promise<boolean>((resolve, reject) => {
        const tick = (now: number) => {
          try {
            if (document.hidden) throw hiddenError();
            const t = Math.min(film.durationSec, (now - started) / 1000);
            film.renderFrame(ctx, t, state);
            stage.update(film, t, true);
            const progress = Math.floor(t / film.durationSec * 98);
            if (progress > lastProgress) {
              lastProgress = progress;
              onProgress?.(progress / 100, t < INTRO ? 'Opening Wrapped' : 'Recording highlights');
            }
            if (t >= film.durationSec) resolve(true);
            else frame = requestAnimationFrame(tick);
          } catch (error) {
            reject(error);
          }
        };
        tick(started);
        timeout = setTimeout(() => reject(new Error('Wrapped film recording was interrupted.')), (film.durationSec + 4) * 1000);
      });
      const reachedEnd = await Promise.race([playback, cancellation, recorded.then(() => false)]);
      clearTimeout(timeout);
      if (cancelled) return null;
      if (!reachedEnd) throw new Error('The browser stopped recording the Wrapped film.');
      onProgress?.(.99, `Encoding ${encoding.ext === 'mp4' ? 'MP4' : 'WebM'}`);
      record.stop();
      const blob = await Promise.race([recorded, cancellation, new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('The browser did not finish encoding the Wrapped film.')), 5000);
      })]);
      if (cancelled) return null;
      if (document.hidden) throw hiddenError();
      if (!blob?.size) throw new Error('The browser produced an empty Wrapped film.');
      const filename = collectorCardFileName(safe, { format, privacy }).replace(/\.png$/, `.${encoding.ext}`);
      onProgress?.(1, 'Wrapped film ready');
      return { blob, filename, mimeType: record.mimeType || encoding.mimeType, ext: encoding.ext };
    } finally {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      } finally {
        capture?.getTracks().forEach((track) => track.stop());
        audio?.stream.getTracks().forEach((track) => track.stop());
        audio?.close();
      }
    }
  })();

  return { cancel: () => { cancelled = true; signalCancel(); }, done };
}
