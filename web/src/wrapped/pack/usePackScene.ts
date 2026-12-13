import { useEffect, useRef, useState } from 'react';
import type { PackPose } from './scene.ts';
import foil from './foil.svg?raw';

const imageUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const escapeText = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export function foilPrint(wallet: boolean, stamp: string, count: number) {
  const print = foil
    .replaceAll('@NAME@', wallet ? 'WALLET' : 'SOLANA')
    .replace('@EDITION@', escapeText(count ? `${stamp}   ·   ${count} CARDS` : stamp))
    .replace('@ACTION@', count ? 'DRAG TO RIP' : 'SEALED');
  return imageUrl(wallet ? print.replaceAll('url(#rail)', 'url(#gem)').replace('#c14482', '#157087') : print);
}

/** The HTML image remains the source of truth for sizing and the fallback for every failure path. */
export function usePackScene(src: string, serial: string | undefined, reduce: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const print = useRef<HTMLImageElement>(null);
  const pose = useRef<PackPose>({ x: 0, y: 0, tear: 0, burstAt: null });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    const image = print.current;
    if (!el || !image || reduce || !serial) return;
    let stopped = false;
    let release: (() => void) | null = null;
    function stop() {
      stopped = true;
      release?.();
      release = null;
      setReady(false);
    }
    el.addEventListener('webglcontextlost', stop);
    // No Three.js on Home, deep-linked stories, locked wallets or reduced motion.
    // WebGL uploads SVGs at the element's layout size. Decode at intrinsic size off the page.
    const texture = new Image();
    texture.src = src;
    void Promise.all([import('./scene.ts'), import('./collector.svg?raw'), texture.decode()])
      .then(async ([scene, art]) => {
        const card = new Image();
        card.src = imageUrl(art.default.replace('@SERIAL@', escapeText(serial)));
        await card.decode();
        if (stopped || pose.current.burstAt !== null) return;
        release = scene.createPackScene(el, image, texture, card, pose.current);
        setReady(!!release);
      })
      .catch(stop);
    return () => {
      el.removeEventListener('webglcontextlost', stop);
      stop();
    };
  }, [src, serial, reduce]);
  return { canvas, print, pose, ready };
}
