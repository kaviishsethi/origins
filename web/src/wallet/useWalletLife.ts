// Origins useWalletLife — Phase 3.
//
// Streams one wallet's life from `/api/wallet/:address/stream` so stop 00 can show real incubating
// progress while the server scans 30-day windows. If SSE cannot connect, the hook gracefully falls
// back to the one-shot `/api/wallet/:address` endpoint. Everything is read-only; no wallet ever signs.

import { useCallback, useEffect, useState } from 'react';
import type { WalletLife, WalletProgressEvent } from '../../../shared/types.ts';

export interface WalletLifeState {
  life: WalletLife | null;
  progress: WalletProgressEvent | null;
  loading: boolean;
  error: string | null;
  reset: () => void;
}

interface StreamErrorPayload {
  error?: string;
}

function parseJson<T>(data: string): T | null {
  try {
    return JSON.parse(data) as T;
  } catch {
    return null;
  }
}

export function useWalletLife(address: string | null): WalletLifeState {
  const [life, setLife] = useState<WalletLife | null>(null);
  const [progress, setProgress] = useState<WalletProgressEvent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const reset = useCallback(() => {
    setLife(null);
    setProgress(null);
    setError(null);
    setLoading(Boolean(address));
    setAttempt((n) => n + 1);
  }, [address]);

  useEffect(() => {
    if (!address) {
      setLife(null);
      setProgress(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let stream: EventSource | null = null;
    let finished = false;
    let fallbackStarted = false;

    setLife(null);
    setProgress({ stage: 'hatching', message: 'connecting to CoinGecko…', percent: 4 });
    setError(null);
    setLoading(true);

    const finish = () => {
      finished = true;
      stream?.close();
    };

    const fallbackFetch = async () => {
      if (fallbackStarted || cancelled || finished) return;
      fallbackStarted = true;
      stream?.close();
      try {
        const response = await fetch(`/api/wallet/${encodeURIComponent(address)}`, {
          headers: { accept: 'application/json' },
        });
        const body = (await response.json().catch(() => ({}))) as WalletLife | { error?: string };
        if (cancelled || finished) return;
        if (!response.ok || !('hatchDate' in body)) {
          throw new Error('error' in body && body.error ? body.error : 'CoinGecko could not read this wallet right now.');
        }
        setLife(body as WalletLife);
        setProgress({ stage: 'done', message: 'Your life is ready.', percent: 100 });
        setLoading(false);
        finished = true;
      } catch (err) {
        if (cancelled || finished) return;
        setError(err instanceof Error ? err.message : 'Could not read this wallet.');
        setLoading(false);
        finished = true;
      }
    };

    try {
      stream = new EventSource(`/api/wallet/${encodeURIComponent(address)}/stream`);
    } catch {
      void fallbackFetch();
      return () => {
        cancelled = true;
      };
    }

    stream.addEventListener('progress', (event) => {
      if (cancelled || finished) return;
      const data = parseJson<WalletProgressEvent>((event as MessageEvent).data);
      if (!data) return;
      setProgress(data);
      setLoading(true);
    });

    stream.addEventListener('result', (event) => {
      if (cancelled || finished) return;
      const data = parseJson<WalletLife>((event as MessageEvent).data);
      if (!data) return;
      setLife(data);
      setProgress({ stage: 'done', message: 'Your life is ready.', percent: 100 });
      setLoading(false);
      finish();
    });

    stream.addEventListener('error', (event) => {
      if (cancelled || finished) return;
      const data = typeof (event as MessageEvent).data === 'string'
        ? parseJson<StreamErrorPayload>((event as MessageEvent).data)
        : null;
      if (data?.error) {
          setError(data.error);
        setLoading(false);
        finish();
        return;
      }
      // A bare Event error means the stream itself failed (before any data, or mid-way). Never let
      // EventSource silently reconnect and restart the scan: close it and finish with the plain GET
      // endpoint, which is the same computation (and is cached server-side once the scan completes).
      void fallbackFetch();
    });

    return () => {
      cancelled = true;
      stream?.close();
    };
  }, [address, attempt]);

  return { life, progress, loading, error, reset };
}
