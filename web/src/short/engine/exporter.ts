// Records a playing film canvas (and its soundtrack) into an MP4 where the browser can (X and most social apps take
// only MP4), else a .webm. The film plays in real time while recording, so the caller restarts it at 0 and stops the
// recorder after the last frame.

/**
 * Flat vector art at 1080p stays crisp at this rate once the grain holds still (see drawGrain); with
 * boiling grain the encoder overshoots any target, which is what made the first exports ~50 MB.
 */
const VIDEO_BPS = 2_000_000;
const AUDIO_BPS = 128_000;
export const EXPORT_WIDTH = 1920;

export interface FilmFormatInfo {
  mimeType: string;
  ext: 'mp4' | 'webm';
}

/** Best first: H.264 + AAC in MP4, then VP9/VP8 + Opus in WebM. */
const FILM_FORMATS: readonly FilmFormatInfo[] = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
  { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
  { mimeType: 'video/mp4', ext: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
  { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
  { mimeType: 'video/webm', ext: 'webm' },
];

/** The first container this browser can record, or null when it cannot record at all. */
export function preferredFilmFormat(): FilmFormatInfo | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
  return FILM_FORMATS.find(({ mimeType }) => MediaRecorder.isTypeSupported(mimeType)) ?? null;
}

export interface Recording {
  /** Stop and resolve `done` with the file; `cancel` resolves it with null. */
  stop(cancel?: boolean): void;
  readonly stopping: boolean;
  readonly done: Promise<Blob | null>;
  /** The file extension of the container being recorded. */
  readonly ext: FilmFormatInfo['ext'];
}

/** Throws a user-facing message when this browser cannot record. */
export function startRecording(canvas: HTMLCanvasElement, audio: MediaStream | null): Recording {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('This browser cannot record a canvas. Try Chrome, Edge or Firefox.');
  }
  const format = preferredFilmFormat();
  if (!format) throw new Error('This browser cannot record video.');
  const stream = canvas.captureStream(60);
  audio?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  const rec = new MediaRecorder(stream, { mimeType: format.mimeType, videoBitsPerSecond: VIDEO_BPS, audioBitsPerSecond: AUDIO_BPS });
  const chunks: Blob[] = [];
  let stopping = false;
  let cancelled = false;
  const done = new Promise<Blob | null>((resolve) => {
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = () => {
      stream.getVideoTracks().forEach((tr) => tr.stop());
      resolve(cancelled ? null : new Blob(chunks, { type: format.mimeType.split(';')[0] }));
    };
  });
  rec.start(250);
  return {
    stop(cancel = false) {
      cancelled ||= cancel;
      stopping = true;
      if (rec.state !== 'inactive') rec.stop();
    },
    get stopping() {
      return stopping;
    },
    done,
    ext: format.ext,
  };
}

/** `origins-great-filter`, `mp4` → `origins-great-filter-2026-12-04.mp4`. */
export function datedFilename(stem: string, ext: FilmFormatInfo['ext']): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${stem}-${ymd}.${ext}`;
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
