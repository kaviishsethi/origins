// Mastering for publishing: a film's soundtrack to -14 LUFS integrated (ITU-R BS.1770-4), the level video platforms
// play at, with a 5 ms look-ahead limiter holding peaks under -1.5 dBFS, so the AAC encode stays under -1 dBTP; then
// its last 1.2 s fade out, so the film ends in silence instead of cutting off mid-note. masterWav(path) rewrites a
// 16-bit stereo 48 kHz WAV in place and reports the loudness before and after, and the deepest gain reduction.
import { readFileSync, writeFileSync } from 'node:fs';

const TARGET = -14;
const CEILING = 10 ** (-1.5 / 20);
const RATE = 48000;
/** Look-ahead and release of the limiter, in samples. */
const AHEAD = Math.round(0.005 * RATE);
const RELEASE = 1 - Math.exp(-1 / (0.08 * RATE));
/** The fade-out at the end, and the silence after it, in samples. */
const FADE = Math.round(1.2 * RATE);
const TAIL = Math.round(0.1 * RATE);

/** The PCM of a 16-bit stereo 48 kHz WAV, and where its data starts, read chunk by chunk. */
function readWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let fmt = null;
  for (let p = 12; p + 8 <= buf.length; ) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') {
      if (!fmt || fmt.ch !== 2 || fmt.rate !== RATE || fmt.bits !== 16) throw new Error(`need 16-bit stereo ${RATE} Hz, got ${JSON.stringify(fmt)}`);
      const n = Math.floor(Math.min(size, buf.length - p - 8) / 4);
      const L = new Float64Array(n);
      const R = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        L[i] = buf.readInt16LE(p + 8 + i * 4) / 32768;
        R[i] = buf.readInt16LE(p + 10 + i * 4) / 32768;
      }
      return { L, R, at: p + 8 };
    }
    p += 8 + size + (size & 1);
  }
  throw new Error('no data chunk');
}

/** One biquad, direct form II transposed. */
function biquad(x, [b0, b1, b2], [a1, a2]) {
  const y = new Float64Array(x.length);
  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const o = b0 * v + z1;
    z1 = b1 * v - a1 * o + z2;
    z2 = b2 * v - a2 * o;
    y[i] = o;
  }
  return y;
}
/** BS.1770's K-weighting at 48 kHz: a high shelf for the head, then a high-pass. */
const kweight = (x) => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]), [1, -2, 1], [-1.99004745483398, 0.99007225036621]);

/** Integrated loudness, LUFS: 400 ms blocks every 100 ms, gated at -70 LUFS and 10 LU under the ungated level. */
function loudness(L, R) {
  const kl = kweight(L);
  const kr = kweight(R);
  const blk = 0.4 * RATE;
  const hop = 0.1 * RATE;
  const power = [];
  for (let s = 0; s + blk <= kl.length; s += hop) {
    let sum = 0;
    for (let i = s; i < s + blk; i++) sum += kl[i] * kl[i] + kr[i] * kr[i];
    power.push(sum / blk);
  }
  const lufs = (p) => -0.691 + 10 * Math.log10(p);
  const mean = (ps) => ps.reduce((a, b) => a + b, 0) / ps.length;
  const loud = power.filter((p) => lufs(p) > -70);
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((p) => lufs(p) > gate)));
}

/** L and R times `gain`, a peak over the ceiling turned down just enough: the gain each sample needs, its minimum over
 *  the next AHEAD samples, a smooth recovery after, and an AHEAD-long average so the gain eases down before a peak and
 *  is low enough on it. Returns the deepest reduction, dB. */
function limit(L, R, gain) {
  const n = L.length;
  const need = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const peak = Math.max(Math.abs(L[i]), Math.abs(R[i])) * gain;
    need[i] = peak > CEILING ? CEILING / peak : 1;
  }
  // The minimum of need[i .. i + AHEAD - 1], from the end, with a deque of rising minima.
  const ahead = new Float64Array(n);
  const dq = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (tail > head && need[dq[tail - 1]] >= need[i]) tail--;
    dq[tail++] = i;
    while (dq[head] > i + AHEAD - 1) head++;
    ahead[i] = need[dq[head]];
  }
  let r = 1;
  for (let i = 0; i < n; i++) ahead[i] = r = Math.min(ahead[i], r + (1 - r) * RELEASE);
  let sum = 0;
  let deepest = 1;
  for (let i = 0; i < n; i++) {
    sum += ahead[i] - (i >= AHEAD ? ahead[i - AHEAD] : 0);
    const g = sum / Math.min(i + 1, AHEAD);
    deepest = Math.min(deepest, g);
    L[i] *= gain * g;
    R[i] *= gain * g;
  }
  return -20 * Math.log10(deepest);
}

/** The end of L and R faded out along a half cosine, then silent for TAIL samples. */
function fadeOut(L, R) {
  const end = L.length - TAIL;
  for (let i = Math.max(0, end - FADE); i < L.length; i++) {
    const g = i >= end ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * (i - (end - FADE))) / FADE);
    L[i] *= g;
    R[i] *= g;
  }
}

export function masterWav(path) {
  const buf = readFileSync(path);
  const { L, R, at } = readWav(buf);
  const before = loudness(L, R);
  // Gain to the target, then limit; the limiter takes a little level off the loudest moments, so make that back once.
  let gainDb = TARGET - before;
  let out;
  let limitedDb = 0;
  for (let pass = 0; pass < 2; pass++) {
    out = [Float64Array.from(L), Float64Array.from(R)];
    limitedDb = limit(out[0], out[1], 10 ** (gainDb / 20));
    const now = loudness(out[0], out[1]);
    if (Math.abs(now - TARGET) < 0.1) break;
    gainDb += TARGET - now;
  }
  fadeOut(out[0], out[1]);
  const q = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32768)));
  for (let i = 0; i < out[0].length; i++) {
    buf.writeInt16LE(q(out[0][i]), at + i * 4);
    buf.writeInt16LE(q(out[1][i]), at + i * 4 + 2);
  }
  writeFileSync(path, buf);
  return { before, after: loudness(out[0], out[1]), gainDb, limitedDb };
}
