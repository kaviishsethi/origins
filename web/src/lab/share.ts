// Ways a Lab view leaves the site: copy an <iframe> embed, copy the X thread, trigger a download.

import { useCallback, useEffect, useRef, useState } from 'react';

/** Absolute URL of an Origins path on the current host. */
export function originsUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/** A clean, responsive iframe snippet for writers. */
export function embedSnippet(path: string, title: string, height = 480): string {
  return `<iframe src="${originsUrl(path)}" title="${title}" width="100%" height="${height}" style="border:0;border-radius:16px;max-width:800px" loading="lazy"></iframe>`;
}

/** The dispatch thread, renumbered 1/4 … 4/4 (the server numbers posts 2–4 as "1/" … "3/"). */
export function numberedThread(posts: string[]): string[] {
  const n = posts.length;
  return posts.map((p, i) => `${i + 1}/${n} ${p.replace(/^\d+\/\d*\s*/, '')}`);
}

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Insecure origins and some iframes refuse the async API: fall back to a hidden textarea.
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('Copy is blocked in this browser.');
}

/** `copy(key, text)` copies and flags `key` as copied for 1.6 s, so one button at a time says "Copied!". */
export function useCopy(): { copied: string | null; failed: string | null; copy: (key: string, text: string) => void } {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback((key: string, text: string) => {
    writeClipboard(text).then(
      () => {
        setFailed(null);
        setCopied(key);
      },
      () => {
        setCopied(null);
        setFailed(key);
      },
    );
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(null);
      setFailed(null);
    }, 1600);
  }, []);
  return { copied, failed, copy };
}

/** Save a blob under `filename`. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Runs an async save and reports 'idle' | 'busy' | 'done' | 'error' for the button label. */
export function useSave(): { state: 'idle' | 'busy' | 'done' | 'error'; run: (job: () => Promise<void>) => void } {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = useCallback((job: () => Promise<void>) => {
    window.clearTimeout(timer.current);
    setState('busy');
    const settle = (next: 'done' | 'error') => {
      setState(next);
      timer.current = window.setTimeout(() => setState('idle'), 2400);
    };
    job().then(
      () => settle('done'),
      () => settle('error'),
    );
  }, []);
  return { state, run };
}

export function saveLabel(state: 'idle' | 'busy' | 'done' | 'error'): string {
  return state === 'busy' ? 'Saving…' : state === 'done' ? 'Saved' : state === 'error' ? 'Save failed' : 'Save PNG';
}
