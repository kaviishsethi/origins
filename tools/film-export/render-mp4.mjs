// Frame-exact film export (macOS): renders the film's own renderFrame(t) at t = i/fps into a 1920×1080 canvas in
// headless Chrome, pipes each frame as a PNG into mp4enc (AVFoundation H.264), renders the soundtrack offline through
// the film's own scheduleAudio, masters it to -14 LUFS (master.mjs), encodes it to AAC with afconvert, and muxes the
// two. Unlike the in-app recorder, no frame depends on how fast this machine draws. About 14 minutes for a 114 s film
// at 60 fps.
//
// Needs: the web dev server running (npm run dev; the page imports the film's audio module from it), Google Chrome,
// the Xcode command line tools (for swiftc), and puppeteer-core. Don't edit the film while it renders: a hot reload
// would land mid-film. Usage:
//   node tools/film-export/render-mp4.mjs <story url> <out.mp4> [fps=60] [bitsPerSecond=16000000] [from=0] [to=end]
//   e.g. node tools/film-export/render-mp4.mjs http://127.0.0.1:8793/stories/the-christmas-dog ep1.mp4
// (from/to render a slice for testing; a full render also holds the last frame for 0.5 s, as the player's export does.)
// Check a result with: tools/film-export/mp4enc probe <file.mp4>   and   mp4enc frame <file.mp4> <seconds> <out.png>
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { masterWav } from './master.mjs';
const require = createRequire(import.meta.url);
// puppeteer-core isn't a dependency of the app; use any install Node can find, else the one already on this Mac.
const puppeteer = (() => {
  for (const id of ['puppeteer-core', '/Users/kaviishsethi/tools/doop/node_modules/puppeteer-core']) {
    try {
      return require(id);
    } catch {}
  }
  throw new Error('puppeteer-core not found: npm install --no-save puppeteer-core');
})();

const [url, out, fpsArg, bpsArg, fromArg, toArg] = process.argv.slice(2);
if (!url || !out) throw new Error('usage: node render-mp4.mjs <url> <out.mp4> [fps] [bps] [from] [to]');
const FPS = Number(fpsArg ?? 60);
const BPS = Number(bpsArg ?? 16_000_000);
const HOLD = 0.5;
const W = 1920;
const H = 1080;
const here = dirname(fileURLToPath(import.meta.url));
const ENC = join(here, 'mp4enc');
const SRC = join(here, 'mp4enc.swift');
if (!existsSync(ENC) || statSync(ENC).mtimeMs < statSync(SRC).mtimeMs) {
  console.log('building mp4enc…');
  execFileSync('/usr/bin/swiftc', ['-O', SRC, '-o', ENC], { stdio: 'inherit' });
}
const tmp = mkdtempSync(join(tmpdir(), 'film-export-'));
const t0 = Date.now();

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-first-run', '--no-default-browser-check'],
  defaultViewport: { width: 640, height: 400, deviceScaleFactor: 1 },
});
try {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  // Let this script stop the player's own frame loop, so it doesn't draw alongside the export.
  await page.evaluateOnNewDocument(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__qaFreeze = false;
    window.requestAnimationFrame = (cb) => raf(function tick(ts) { if (window.__qaFreeze) raf(tick); else cb(ts); });
  });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForSelector('canvas.gf-canvas', { timeout: 120000 });
  await new Promise((r) => setTimeout(r, 1000));
  const film = await page.evaluate(async (W, H) => {
    await document.fonts.ready;
    const el = document.querySelector('canvas.gf-canvas');
    let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber$'))];
    while (f && !(f.memoizedProps?.film && typeof f.memoizedProps.film.renderFrame === 'function')) f = f.return;
    if (!f) throw new Error('no film on this page');
    window.__qaFilm = f.memoizedProps.film;
    window.__qaFreeze = true;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    window.__qaCanvas = c;
    window.__qaG = c.getContext('2d', { alpha: false });
    return { id: window.__qaFilm.id, D: window.__qaFilm.durationSec, audio: !!window.__qaFilm.scheduleAudio };
  }, W, H);
  const from = Number(fromArg ?? 0);
  const full = toArg === undefined;
  const to = full ? film.D : Number(toArg);
  const total = Math.round((to - from) * FPS) + 1 + (full ? Math.round(HOLD * FPS) : 0);
  console.log(`${film.id}: ${film.D} s, rendering ${from}–${to} s at ${FPS} fps, ${total} frames`);

  // The soundtrack, offline: the film's own scheduler on a FilmAudio whose context is an OfflineAudioContext,
  // fed in the same 0.25 s slices, with the same 0.6 s session fade-in and master chain as playback.
  const audioSecs = to - from + (full ? HOLD : 0) + 1 / FPS;
  let wav = null;
  if (film.audio) {
    const size = await page.evaluate(async (from, secs) => {
      const { FilmAudio } = await import('/src/short/engine/audio.ts');
      const film = window.__qaFilm;
      const rate = 48000;
      const ctx = new OfflineAudioContext(2, Math.ceil(secs * rate), rate);
      const fa = Object.create(FilmAudio.prototype);
      fa.ctx = ctx;
      fa.bus = ctx.createGain();
      fa.bus.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      fa.bus.connect(comp);
      comp.connect(ctx.destination);
      fa.noise = ctx.createBuffer(1, rate * 2, rate);
      const nd = fa.noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0, 0);
      out.gain.linearRampToValueAtTime(1, 0.6);
      out.connect(fa.bus);
      const nodes = [];
      fa.live = { out, offset: -from, horizon: from - 0.05, nodes, at: (ft) => Math.max(0, ft + -from), own: (n) => nodes.push(n) };
      for (let p = from - 0.05; p < from + secs; p += 0.25) film.scheduleAudio(fa, p, p + 0.25);
      const buf = await ctx.startRendering();
      const n = buf.length;
      const L = buf.getChannelData(0);
      const R = buf.getChannelData(1);
      const bytes = new Uint8Array(44 + n * 4);
      const v = new DataView(bytes.buffer);
      const str = (o, s) => [...s].forEach((ch, i) => (bytes[o + i] = ch.charCodeAt(0)));
      str(0, 'RIFF');
      v.setUint32(4, 36 + n * 4, true);
      str(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 2, true);
      v.setUint32(24, rate, true);
      v.setUint32(28, rate * 4, true);
      v.setUint16(32, 4, true);
      v.setUint16(34, 16, true);
      str(36, 'data');
      v.setUint32(40, n * 4, true);
      const q = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
      for (let i = 0; i < n; i++) {
        v.setInt16(44 + i * 4, q(L[i]), true);
        v.setInt16(46 + i * 4, q(R[i]), true);
      }
      window.__qaWav = bytes;
      return bytes.length;
    }, from, audioSecs);
    const parts = [];
    for (let o = 0; o < size; o += 4 << 20) {
      const b64 = await page.evaluate((o, n) => {
        const b = window.__qaWav.subarray(o, o + n);
        let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return btoa(s);
      }, o, 4 << 20);
      parts.push(Buffer.from(b64, 'base64'));
    }
    await page.evaluate(() => (window.__qaWav = null));
    wav = join(tmp, 'audio.wav');
    writeFileSync(wav, Buffer.concat(parts));
    const m = masterWav(wav);
    console.log(`audio: ${(size / 1e6).toFixed(1)} MB WAV in ${((Date.now() - t0) / 1000).toFixed(1)} s, mastered from ${m.before.toFixed(1)} to ${m.after.toFixed(1)} LUFS (${m.gainDb >= 0 ? '+' : ''}${m.gainDb.toFixed(1)} dB, peaks limited by up to ${m.limitedDb.toFixed(1)} dB)`);
  }

  // The picture: every frame at its exact time, PNG-piped into the encoder.
  const video = join(tmp, 'video.mp4');
  const enc = spawn(ENC, ['encode', video, String(FPS), String(W), String(H), String(BPS)], { stdio: ['pipe', 'pipe', 'inherit'] });
  let encOut = '';
  enc.stdout.on('data', (d) => (encOut += d));
  const encDone = once(enc, 'close');
  const tv = Date.now();
  for (let i = 0; i < total; i++) {
    const t = Math.min(to, from + i / FPS);
    const b64 = await page.evaluate(async (t) => {
      const g = window.__qaG;
      g.setTransform(window.__qaCanvas.width / 1280, 0, 0, window.__qaCanvas.width / 1280, 0, 0);
      window.__qaFilm.renderFrame(g, t, { exporting: true });
      const blob = await new Promise((r) => window.__qaCanvas.toBlob(r, 'image/png'));
      const b = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode.apply(null, b.subarray(k, k + 0x8000));
      return btoa(s);
    }, t);
    const png = Buffer.from(b64, 'base64');
    const head = Buffer.alloc(4);
    head.writeUInt32BE(png.length);
    if (!enc.stdin.write(Buffer.concat([head, png]))) await once(enc.stdin, 'drain');
    if (i % 300 === 0 || i === total - 1) {
      const per = (Date.now() - tv) / (i + 1);
      console.log(`frame ${i + 1}/${total} (t ${t.toFixed(2)}) ${per.toFixed(0)} ms/frame, ~${(((total - i - 1) * per) / 60000).toFixed(1)} min left`);
    }
  }
  enc.stdin.end();
  const [code] = await encDone;
  if (code !== 0) throw new Error(`encoder exited ${code}`);
  console.log(`video: ${encOut.trim()} in ${((Date.now() - tv) / 1000).toFixed(1)} s`);

  if (wav) {
    const m4a = join(tmp, 'audio.m4a');
    execFileSync('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '192000', '-q', '127', wav, m4a]);
    execFileSync(ENC, ['mux', video, m4a, out], { stdio: 'inherit' });
  } else {
    execFileSync('/bin/cp', [video, out]);
  }
  console.log(`wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(logs.length ? `console:\n${logs.slice(0, 10).join('\n')}` : 'console: clean');
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
