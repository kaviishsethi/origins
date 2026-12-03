// Origins Art Registry — Phase 2A.
//
// Loads all 28 master SVGs verbatim via Vite `?raw` imports and places them natively inside our
// world <svg>. We NEVER redraw an asset inline (docs/CHARACTER.md §2, §7). Each file's <title>
// and any <defs> are stripped: the flag's Solana gradient (id "gg-solg") is hoisted into
// <ArtSharedDefs /> so mounting many flags never duplicates an id.

import { createElement, type ReactElement } from 'react';

import { INK } from '../world/palettes.ts';

import walk from './gecko/walk.svg?raw';
import hatch from './gecko/hatch.svg?raw';
import cheer from './gecko/cheer.svg?raw';
import startled from './gecko/startled.svg?raw';
import mark from './gecko/mark.svg?raw';

import ancientOne from './creatures/ancient-one.svg?raw';
import survivor from './creatures/survivor.svg?raw';
import fossilCollector from './creatures/fossil-collector.svg?raw';
import hatchlingHunter from './creatures/hatchling-hunter.svg?raw';
import fireStarter from './creatures/fire-starter.svg?raw';
import grazer from './creatures/grazer.svg?raw';
import shellback from './creatures/shellback.svg?raw';
import mayfly from './creatures/mayfly.svg?raw';
import jellyfish from './creatures/jellyfish.svg?raw';
import trilobite from './creatures/trilobite.svg?raw';
import shrew from './creatures/shrew.svg?raw';

import lavaRocks from './flora/lava-rocks.svg?raw';
import reef from './flora/reef.svg?raw';
import fern from './flora/fern.svg?raw';
import cycad from './flora/cycad.svg?raw';
import conifer from './flora/conifer.svg?raw';
import grass from './flora/grass.svg?raw';
import firstCities from './flora/first-cities.svg?raw';
import ice from './flora/ice.svg?raw';

import egg from './props/egg.svg?raw';
import flag from './props/flag.svg?raw';
import bone from './props/bone.svg?raw';
import ammonite from './props/ammonite.svg?raw';

// ---------------------------------------------------------------------------
// Key unions — one entry per master file (docs/CHARACTER.md §1, §5, §6).
// ---------------------------------------------------------------------------

export type GeckoKey = 'walk' | 'hatch' | 'cheer' | 'startled' | 'mark';

export type CreatureKey =
  | 'ancient-one'
  | 'survivor'
  | 'fossil-collector'
  | 'hatchling-hunter'
  | 'fire-starter'
  | 'grazer'
  | 'shellback'
  | 'mayfly'
  | 'jellyfish'
  | 'trilobite'
  | 'shrew';

export type FloraKey =
  | 'lava-rocks'
  | 'reef'
  | 'fern'
  | 'cycad'
  | 'conifer'
  | 'grass'
  | 'first-cities'
  | 'ice';

export type PropKey = 'egg' | 'flag' | 'bone' | 'ammonite';

export type ArtKey = GeckoKey | CreatureKey | FloraKey | PropKey;

// ---------------------------------------------------------------------------
// Parse the raw SVG: keep the viewBox, strip <title>, hoist any <defs>.
// ---------------------------------------------------------------------------

export interface ArtAsset {
  key: ArtKey;
  viewBox: string;
  /** Inner SVG markup — no <svg>, <title>, or <defs>. Safe to inject into a <g>. */
  body: string;
}

const RE_VIEWBOX = /viewBox\s*=\s*["']([^"']+)["']/;
const RE_DEFS = /<defs\b[^>]*>([\s\S]*?)<\/defs>/gi;
const RE_TITLE = /<title\b[^>]*>[\s\S]*?<\/title>/gi;

function parseSvg(raw: string): { viewBox: string; body: string; defs: string[] } {
  const viewBox = RE_VIEWBOX.exec(raw)?.[1] ?? '0 0 100 100';
  const inner = raw.replace(/<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const defs: string[] = [];
  const body = inner
    .replace(RE_DEFS, (_match, content: string) => {
      defs.push(content.trim());
      return '';
    })
    .replace(RE_TITLE, '')
    .trim();
  return { viewBox, body, defs };
}

// ---------------------------------------------------------------------------
// The 28 masters, keyed by canonical name. `Record<ArtKey, string>` makes the
// compiler reject a missing or misspelled key.
// ---------------------------------------------------------------------------

const SOURCES: Record<ArtKey, string> = {
  // gecko
  walk,
  hatch,
  cheer,
  startled,
  mark,
  // creatures
  'ancient-one': ancientOne,
  survivor,
  'fossil-collector': fossilCollector,
  'hatchling-hunter': hatchlingHunter,
  'fire-starter': fireStarter,
  grazer,
  shellback,
  mayfly,
  jellyfish,
  trilobite,
  shrew,
  // flora
  'lava-rocks': lavaRocks,
  reef,
  fern,
  cycad,
  conifer,
  grass,
  'first-cities': firstCities,
  ice,
  // props
  egg,
  flag,
  bone,
  ammonite,
};

export const ART_KEYS = Object.keys(SOURCES) as ArtKey[];
export const ART_COUNT = ART_KEYS.length;

if (ART_COUNT !== 28) {
  throw new Error(`Art registry drift: expected 28 masters, found ${ART_COUNT}.`);
}

const built = {} as Record<ArtKey, ArtAsset>;
const sharedDefs: string[] = [];
for (const key of ART_KEYS) {
  const { viewBox, body, defs } = parseSvg(SOURCES[key]);
  built[key] = { key, viewBox, body };
  sharedDefs.push(...defs);
}

export const ART: Readonly<Record<ArtKey, ArtAsset>> = built;

/** Extracted <defs> (the flag's Solana gradient "gg-solg"), hoisted out of every asset body. */
export const SHARED_DEFS = sharedDefs.join('');

/** One <symbol> per asset, for <use>-based placement (see useArt). */
export const ART_DEFS = ART_KEYS.map(
  (k) => `<symbol id="art-${k}" viewBox="${built[k].viewBox}">${built[k].body}</symbol>`,
).join('');

/** Mount once per scene so the flag's gradient resolves exactly once. */
export function ArtSharedDefs(): ReactElement {
  return createElement('defs', { dangerouslySetInnerHTML: { __html: SHARED_DEFS } });
}

/** Exact <use> for an asset — position and scale match the file 1:1 (needs ART_DEFS mounted). */
export function useArt(name: ArtKey): string {
  const a = built[name];
  const [minX, minY, w, h] = a.viewBox.split(/\s+/).map(Number);
  return `<use href="#art-${name}" x="${minX}" y="${minY}" width="${w}" height="${h}" />`;
}

// ---------------------------------------------------------------------------
// <ArtSprite> — place one master inside the world <svg>, never redrawn.
// ---------------------------------------------------------------------------

export interface ArtSpriteProps {
  name: ArtKey;
  /** World position of the asset's origin (feet/base, or body centre for swimmers/fliers). */
  x?: number;
  y?: number;
  /** 1 unit = 1 px at scale 1 (docs/CHARACTER.md §2). */
  scale?: number;
  /** Mirror along the vertical axis: scale(-1, 1). */
  flipX?: boolean;
  /** Rotation in degrees around the origin (the gecko follows the ground slope, ±22°). */
  rotate?: number;
  /** Soft cast shadow under a grounded asset. `true` = default; number = ellipse rx in px. */
  shadow?: boolean | number;
  className?: string;
}

export function ArtSprite({
  name,
  x = 0,
  y = 0,
  scale = 1,
  flipX = false,
  rotate = 0,
  shadow = false,
  className,
}: ArtSpriteProps): ReactElement {
  const asset = built[name];
  const sx = scale * (flipX ? -1 : 1);
  const transform = `translate(${x} ${y}) rotate(${rotate}) scale(${sx} ${scale})`;
  const rx = shadow === true ? 64 : typeof shadow === 'number' ? shadow : 0;
  const children: ReactElement[] = [];
  if (rx > 0) {
    children.push(
      createElement('ellipse', {
        cx: 0,
        cy: 2,
        rx,
        ry: Math.max(1, rx * 0.11),
        fill: INK,
        opacity: 0.25,
      }),
    );
  }
  children.push(createElement('g', { dangerouslySetInnerHTML: { __html: asset.body } }));
  return createElement('g', { className, transform, 'data-art': name }, ...children);
}
