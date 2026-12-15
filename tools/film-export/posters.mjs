// Episode posters: one still per Solana Stories film, drawn by the film's own renderFrame(t) at a moment with no
// caption on screen, so the Season Program shows the real films without playing them. Needs the site served
// (npm start -w server, or the Vite dev server) and Google Chrome. Writes web/public/stories/<slug>/poster.webp.
//   node tools/film-export/posters.mjs [base=http://127.0.0.1:8792] [slug=t ...]   (t overrides a poster's moment)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const puppeteer = (() => {
  for (const id of ['puppeteer-core', '/Users/kaviishsethi/tools/doop/node_modules/puppeteer-core']) {
    try {
      return require(id);
    } catch {}
  }
  throw new Error('puppeteer-core not found: npm install --no-save puppeteer-core');
})();

/** The second of each film its poster shows: the moment that says what the episode is about. */
const MOMENTS = {
  'the-fastest-road': 12.5,
  'the-builders-stayed': 17.5,
  'rush-hour': 7.5,
  'the-top': 32.5,
  'wall-street-moves-in': 12.5,
  'busiest-ever': 17.5,
  'still-open': 22.5,
};
const args = process.argv.slice(2);
const base = args[0]?.startsWith('http') ? args.shift() : 'http://127.0.0.1:8792';
for (const a of args) {
  const [slug, t] = a.split('=');
  MOMENTS[slug] = Number(t);
}
const W = 1280;
const H = 720;
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--no-first-run'],
  defaultViewport: { width: 1280, height: 800 },
});
try {
  for (const [slug, t] of Object.entries(MOMENTS)) {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(`${base}/stories/${slug}`, { waitUntil: 'networkidle2', timeout: 120000 });
    await page.waitForSelector('canvas.gf-canvas', { timeout: 120000 });
    const url = await page.evaluate(
      async (t, W, H) => {
        await document.fonts.ready;
        const el = document.querySelector('canvas.gf-canvas');
        let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber$'))];
        while (f && !(f.memoizedProps?.film && typeof f.memoizedProps.film.renderFrame === 'function')) f = f.return;
        if (!f) throw new Error('no film on this page');
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d', { alpha: false });
        g.setTransform(W / 1280, 0, 0, H / 720, 0, 0);
        const film = f.memoizedProps.film;
        // A poster shows the picture without its caption: skip the caption's pill (history/toon.ts drawCaption) and
        // the one line of text drawn on it.
        const proto = CanvasRenderingContext2D.prototype;
        const [fill, fillText] = [proto.fill, proto.fillText];
        let onPill = false;
        proto.fill = function (...args) {
          if (this.fillStyle !== 'rgba(4, 4, 18, 0.42)') return fill.apply(this, args);
          onPill = true;
        };
        proto.fillText = function (...args) {
          if (onPill) return void (onPill = false);
          return fillText.apply(this, args);
        };
        film.renderFrame(g, t, { exporting: true });
        // Films may lazy-load art on the first draw; draw again so the still has it.
        await new Promise((r) => setTimeout(r, 800));
        onPill = false;
        film.renderFrame(g, t, { exporting: true });
        return c.toDataURL('image/webp', 0.82);
      },
      t,
      W,
      H,
    );
    const out = join(root, 'web/public/stories', slug, 'poster.webp');
    writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${slug} @ ${t}s -> ${out}`);
    await page.close();
  }
} finally {
  await browser.close();
}
