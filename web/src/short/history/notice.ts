// The news, as a phone's alert dropping in at the top of the frame: what happened outside the story, to whom, and when.
// Real names and dates make an era relatable. Exchange names are plain text, never logos. Approved from the Dec 5 style
// frame.

import { clamp, easeOut, lerp, prog, setFont } from '../engine/kit.ts';

type G = CanvasRenderingContext2D;

export interface Notice {
  /** When it drops in. */
  at: number;
  /** When it starts to leave. */
  until: number;
  title: string;
  body: string;
  /** The day it happened, as printed ("Nov 11, 2022"). */
  date: string;
  /** Fills the round avatar of radius r at (cx, cy); clipped to it. */
  avatar: (g: G, cx: number, cy: number, r: number) => void;
}

const CARD = { x: 310, y: 24, w: 660, h: 92, r: 22 };
/** A newer alert pushes the ones below it down this far. */
const STEP = 104;
const IN = 0.35;
const OUT = 0.3;
const easeIn = (p: number) => p * p;

/**
 * The alerts showing at t, newest on top: each drops in from above the frame, pushes the older ones down, and leaves
 * up and out. An alert under two newer ones fades out, so at most two show. Draw it on the HUD, above everything but
 * the captions.
 */
export function drawNotices(g: G, notices: readonly Notice[], t: number): void {
  const shown = notices.filter((n) => t >= n.at && t < n.until + OUT).sort((a, b) => a.at - b.at);
  for (const n of shown) {
    const push = shown.reduce((k, m) => (m.at > n.at ? k + easeOut(prog(t, m.at, m.at + IN)) : k), 0);
    const drop = easeOut(prog(t, n.at, n.at + IN));
    const leave = prog(t, n.until, n.until + OUT);
    const alpha = Math.min(clamp(drop * 3), 1 - leave, clamp(2 - push));
    drawCard(g, n, CARD.y + lerp(-110, 0, drop) + STEP * push - 40 * easeIn(leave), alpha);
  }
}

function drawCard(g: G, n: Notice, y: number, alpha: number): void {
  if (alpha <= 0.01) return;
  const { x, w, h, r } = CARD;
  // A shadow's blur and offset ignore the transform, so they are scaled to the canvas by hand.
  const m = g.getTransform();
  const px = Math.hypot(m.a, m.b);
  g.save();
  g.globalAlpha *= alpha;
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.55)';
  g.shadowBlur = 24 * px;
  g.shadowOffsetY = 8 * px;
  g.fillStyle = 'rgba(22, 28, 74, 0.94)';
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  g.restore();
  g.strokeStyle = '#3a4190';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r - 0.75);
  g.stroke();
  const cx = x + 46;
  const cy = y + h / 2;
  const ar = 30;
  g.save();
  g.beginPath();
  g.arc(cx, cy, ar, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#2e3680';
  g.fillRect(cx - ar, cy - ar, ar * 2, ar * 2);
  n.avatar(g, cx, cy, ar);
  g.restore();
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  setFont(g, 24, 800);
  g.fillStyle = '#f3e6c8';
  g.fillText(n.title, x + 92, y + 40);
  setFont(g, 22, 500);
  g.fillStyle = '#cbbfa9';
  g.fillText(n.body, x + 92, y + 70);
  setFont(g, 22, 600);
  g.textAlign = 'right';
  g.fillStyle = '#9ea3d6';
  g.fillText(n.date, x + w - 18, y + 38);
  g.restore();
}
