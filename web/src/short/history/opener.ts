// The series map that opens every Solana Stories film: one winding road from 2017 to today, a stop an episode, and the
// stretch this film covers lit up. The same 3.2 s every time, so the seven films read as one road; an episode can draw
// the map again (drawSeriesMap) to look ahead, lighting the road stop by stop. Light is gold and drawn with the light
// recipe; idle text is cream. Approved in the Dec 5 Ep 1 style frame. The film draws its own vignette over it.

import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog } from '../engine/kit.ts';
import { STAGE_H as H, STAGE_W as W } from '../engine/types.ts';
import { EPISODES } from '../episodes.ts';
import { drawLabel, drawLightGlow, drawLightShapes, withAlpha, type Pt } from './toon.ts';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** How long the opener runs; the film's first scene fades in under its last 0.6 s. */
export const OPENER_END = 3.2;

/** The road's start (2017) and its seven stops, left to right. */
const P: readonly (readonly [number, number])[] = [[60, 560], [250, 500], [420, 528], [585, 452], [745, 470], [905, 398], [1065, 412], [1185, 346]];

/** The road as a polyline of short steps, with the length run so far at each, and where each stop falls along it. */
const ROAD = (() => {
  const pts: Pt[] = [{ x: P[0][0], y: P[0][1] }];
  const stopAt = [0];
  for (let i = 1; i < P.length; i++) {
    const [x0, y0] = P[i - 1];
    const [x1, y1] = P[i];
    const mx = x0 + (x1 - x0) * 0.5;
    for (let k = 1; k <= 24; k++) {
      const u = k / 24;
      const v = 1 - u;
      // The cubic from (x0, y0) to (x1, y1) with both handles at the midpoint's x: flat at every stop.
      pts.push({ x: v * v * v * x0 + 3 * v * v * u * mx + 3 * v * u * u * mx + u * u * u * x1, y: v * v * v * y0 + 3 * v * v * u * y0 + 3 * v * u * u * y1 + u * u * u * y1 });
    }
    stopAt.push(pts.length - 1);
  }
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, len, stopAt };
})();

/** The point at `s` stops along the road (0 is its start, 7 the finale), as an index into the polyline. */
function indexAt(s: number): number {
  const i = clamp(Math.floor(s), 0, P.length - 2);
  const a = ROAD.stopAt[i];
  const b = ROAD.stopAt[i + 1];
  return lerp(a, b, clamp(s - i));
}

/** The road from `s0` to `s1` stops along, as a path. */
function roadPath(m: G, s0: number, s1: number): void {
  const a = indexAt(s0);
  const b = indexAt(s1);
  const at = (f: number): Pt => {
    const i = Math.min(ROAD.pts.length - 2, Math.floor(f));
    const p = ROAD.pts[i];
    const q = ROAD.pts[i + 1];
    return { x: lerp(p.x, q.x, f - i), y: lerp(p.y, q.y, f - i) };
  };
  const start = at(a);
  m.beginPath();
  m.moveTo(start.x, start.y);
  for (let i = Math.ceil(a); i < b; i++) m.lineTo(ROAD.pts[i].x, ROAD.pts[i].y);
  const end = at(b);
  m.lineTo(end.x, end.y);
}

/** "The Builders Stayed" on two lines, at the space nearest its middle; short titles on one. */
function titleLines(title: string): string[] {
  if (title.length <= 12) return [title];
  let best = -1;
  for (let i = 0; i < title.length; i++) if (title[i] === ' ' && (best < 0 || Math.abs(i - title.length / 2) < Math.abs(best - title.length / 2))) best = i;
  return best < 0 ? [title] : [title.slice(0, best), title.slice(best + 1)];
}

export interface MapState {
  /** How much of the road is drawn, in stops from its start (7: all of it). */
  drawn: number;
  /** The lit stretch, in stops along the road: from `lit[0]` to `lit[1]`. */
  lit: readonly [number, number];
  /** Each stop's dot and labels, 0..1, by stop number (1 to 7). */
  shown: (stop: number) => number;
  /** This film's stop, shown brightest. */
  current: number;
  /** A question over the finale's stop, 0..1. */
  question?: number;
  /** The heading over the map, 0..1. */
  heading: number;
}

/** The series map at film time t (for the stars' twinkle and the light's shimmer). */
export function drawSeriesMap(g: G, t: number, s: MapState): void {
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#060a24');
  bg.addColorStop(1, '#121a48');
  g.fillStyle = bg;
  // Past the stage's edges too, for when the camera pushes in off-centre.
  g.fillRect(-W, -H, W * 3, H * 3);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = withAlpha('#eef0ff', (0.15 + 0.4 * hash(i * 5 + 1)) * (0.75 + 0.25 * Math.sin(t * 1.4 + i)));
    const r = 0.6 + hash(i * 5 + 3) * 1.1;
    g.fillRect(hash(i * 5 + 2) * W, hash(i * 5 + 4) * 300, r, r);
  }
  // The road: its kerb, its surface and the dashes down its middle, drawn in from the start.
  if (s.drawn > 0.001) {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#3a4489';
    g.lineWidth = 34;
    roadPath(g, 0, s.drawn);
    g.stroke();
    g.strokeStyle = '#232a5e';
    g.lineWidth = 28;
    roadPath(g, 0, s.drawn);
    g.stroke();
    g.setLineDash([14, 14]);
    g.strokeStyle = withAlpha('#8f92c6', 0.7);
    g.lineWidth = 2.5;
    roadPath(g, 0, s.drawn);
    g.stroke();
    g.restore();
  }
  // The lit stretch: light, so gold, laid over the road the way the spotlights are.
  const [l0, l1] = s.lit;
  if (l1 - l0 > 0.005) {
    drawLightShapes(g, (m, color, strength) => {
      m.save();
      m.filter = 'blur(10px)';
      m.strokeStyle = color;
      m.globalAlpha = strength(0.85);
      m.lineCap = 'round';
      m.lineWidth = 46;
      roadPath(m, l0, l1);
      m.stroke();
      m.restore();
    });
    const head = ROAD.pts[Math.round(indexAt(l1))];
    drawLightGlow(g, head.x, head.y, 90, 0.55);
  }
  // The stops, each with its episode, labelled above and below in turn.
  for (const [i, ep] of EPISODES.entries()) {
    const stop = i + 1;
    const a = clamp(s.shown(stop));
    if (a <= 0.01) continue;
    const [x, y] = P[stop];
    const on = stop >= l0 + 0.5 && stop <= l1 + 0.02;
    const me = stop === s.current;
    const pop = easeBack(clamp(a * 1.4));
    g.save();
    g.globalAlpha *= a * (on || me ? 1 : 0.7);
    g.fillStyle = on ? '#fff1cf' : '#f3e6c8';
    g.beginPath();
    g.arc(x, y, (on ? 13 : 10) * pop, 0, TAU);
    g.fill();
    g.fillStyle = '#232a5e';
    g.beginPath();
    g.arc(x, y, (on ? 5 : 4) * pop, 0, TAU);
    g.fill();
    g.restore();
    const lines = titleLines(ep.title);
    const up = i % 2 === 1;
    const ty = up ? y - 32 - 26 * lines.length - 48 : y + 46;
    const la = a * (me || on ? 1 : 0.72);
    drawLabel(g, `EP ${ep.number}`, x, ty, 22, la * 0.8, '#f3e6c8', 'center', 700);
    lines.forEach((ln, k) => drawLabel(g, ln, x, ty + 27 + 26 * k, 24, la, '#fff6e6', 'center', 800));
    drawLabel(g, ep.years, x, ty + 27 + 26 * lines.length, 22, la * 0.75, '#cbbfa9', 'center', 600);
  }
  // The finale's open question.
  const q = clamp(s.question ?? 0);
  if (q > 0.01) {
    const [x, y] = P[P.length - 1];
    const k = easeBack(q);
    g.save();
    g.globalAlpha *= q;
    g.fillStyle = '#fff6e6';
    g.beginPath();
    g.arc(x, y - 4, 24 * k, 0, TAU);
    g.fill();
    g.restore();
    drawLabel(g, '?', x, y + 6, 32 * k, q, '#232a5e', 'center', 800);
  }
  drawLabel(g, 'SOLANA STORIES', W / 2, 118, 26, 0.9 * s.heading, '#f3e6c8', 'center', 800);
  drawLabel(g, 'The story of Solana, in seven days', W / 2, 154, 22, 0.65 * s.heading, '#f3e6c8', 'center', 600);
}

/** Where a stop is on the map. */
export const stopPoint = (stop: number): Pt => ({ x: P[stop][0], y: P[stop][1] });

/**
 * The opener at film time t (0 to OPENER_END) for episode `ep`: the road draws itself in from 2017, the stops come up
 * one by one, the episode's own stretch lights, and the camera pushes in on it. The caller draws its first scene
 * underneath and passes `alpha` falling to 0 over the last 0.6 s.
 */
export function drawOpener(g: G, t: number, ep: number, alpha: number): void {
  if (alpha <= 0.003) return;
  const lit = easeInOut(prog(t, 1.0, 1.75));
  const push = easeInOut(prog(t, 2.2, OPENER_END));
  const target = stopPoint(ep);
  const zoom = lerp(1, 1.9, push);
  g.save();
  g.globalAlpha *= alpha * easeOut(prog(t, 0, 0.35));
  g.translate(W / 2, H / 2);
  g.scale(zoom, zoom);
  g.translate(-lerp(W / 2, target.x, push), -lerp(H / 2, target.y, push));
  drawSeriesMap(g, t, {
    drawn: 7 * easeInOut(prog(t, 0.15, 1.2)),
    lit: [ep - 1, ep - 1 + lit],
    // The other stops go as the camera pushes in, so only this film's is left over the first scene.
    shown: (stop) => easeOut(prog(t, 0.3 + stop * 0.09, 0.62 + stop * 0.09)) * (stop === ep ? 1 : 1 - prog(t, 2.2, 2.7)),
    current: ep,
    heading: easeOut(prog(t, 0.2, 0.7)) * (1 - push),
  });
  g.restore();
}
