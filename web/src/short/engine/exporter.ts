// Records a playing film canvas (and its soundtrack) into a .webm. The film plays in real time while
// recording, so the caller restarts it at 0 and stops the recorder after the last frame.

/**
 * Flat vector art at 1080p stays crisp at this rate once the grain holds still (see drawGrain); with
 * boiling grain the encoder overshoots any target, which is what made the first exports ~50 MB.
 */
const VIDEO_BPS = 2_000_000;
const AUDIO_BPS = 128_000;
export const EXPORT_WIDTH = 1920;

export interface Recording {
  /** Stop and resolve `done` with the file; `cancel` resolves it with null. */
  stop(cancel?: boolean): void;
  readonly stopping: boolean;
  readonly done: Promise<Blob | null>;
}

/** Throws a user-facing message when this browser cannot record. */
export function startRecording(canvas: HTMLCanvasElement, audio: MediaStream | null): Recording {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('This browser cannot record a canvas. Try Chrome, Edge or Firefox.');
  }
  const stream = canvas.captureStream(60);
  audio?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  const types = audio
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = types.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) {
    stream.getVideoTracks().forEach((tr) => tr.stop());
    throw new Error('This browser cannot record .webm video.');
  }
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BPS, audioBitsPerSecond: AUDIO_BPS });
  const chunks: Blob[] = [];
  let stopping = false;
  let cancelled = false;
  const done = new Promise<Blob | null>((resolve) => {
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = () => {
      stream.getVideoTracks().forEach((tr) => tr.stop());
      resolve(cancelled ? null : new Blob(chunks, { type: 'video/webm' }));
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
  };
}

/** `origins-great-filter` → `origins-great-filter-2026-12-04.webm`. */
export function datedFilename(stem: string): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${stem}-${ymd}.webm`;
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
