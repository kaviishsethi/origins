// The Great Filter's cast, rasterised once from the master SVGs. The one derived sprite is the stone
// fossil: the ammonite with a cool dusk wash over it, so a dead egg reads as rock while keeping the
// file's own three tones.

import walkUrl from '../../../art/gecko/walk.svg?url';
import startledUrl from '../../../art/gecko/startled.svg?url';
import cheerUrl from '../../../art/gecko/cheer.svg?url';
import markUrl from '../../../art/gecko/mark.svg?url';
import eggUrl from '../../../art/props/egg.svg?url';
import ammoniteUrl from '../../../art/props/ammonite.svg?url';
import flagUrl from '../../../art/props/flag.svg?url';
import lavaRocksUrl from '../../../art/flora/lava-rocks.svg?url';
import { glowSprite, loadFonts, loadSprite, makeCanvas, type Sprite } from '../../engine/assets.ts';

export interface Assets {
  walk: Sprite;
  startled: Sprite;
  cheer: Sprite;
  mark: Sprite;
  egg: Sprite;
  ammonite: Sprite;
  fossil: Sprite;
  flag: Sprite;
  lavaRocks: Sprite;
  /** Additive warm glow, 64 px. */
  glow: HTMLCanvasElement;
}

function stoneOf(s: Sprite): Sprite {
  const c = makeCanvas(s.img.width, s.img.height);
  const g = c.getContext('2d')!;
  g.drawImage(s.img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(52, 36, 86, 0.66)';
  g.fillRect(0, 0, c.width, c.height);
  return { ...s, img: c };
}

export async function loadAssets(): Promise<Assets> {
  const [walk, startled, cheer, mark, egg, ammonite, flag, lavaRocks] = await Promise.all([
    loadSprite(walkUrl, 3.2),
    loadSprite(startledUrl, 3.2),
    loadSprite(cheerUrl, 3.2),
    loadSprite(markUrl, 3),
    loadSprite(eggUrl, 1.4),
    loadSprite(ammoniteUrl, 1.2),
    loadSprite(flagUrl, 2.4),
    loadSprite(lavaRocksUrl, 2.6),
  ]);
  await loadFonts(['800 64px Outfit', '700 20px Outfit', '600 16px Outfit']);
  return { walk, startled, cheer, mark, egg, ammonite, fossil: stoneOf(ammonite), flag, lavaRocks, glow: glowSprite() };
}
