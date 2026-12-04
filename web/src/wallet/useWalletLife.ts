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
  const [state, setState] = useState<{
    address: string | null;
    life: WalletLife | null;
    progress: WalletProgressEvent | null;
    loading: boolean;
    error: string | null;
  }>({ address: null, life: null, progress: null, loading: false, error: null });
  const [attempt, setAttempt] = useState(0);

  const reset = useCallback(() => {
    setState({ address, life: null, progress: null, error: null, loading: Boolean(address) });
    setAttempt((n) => n + 1);
  }, [address]);

  useEffect(() => {
    if (!address) {
      setState({ address: null, life: null, progress: null, error: null, loading: false });
      return;
    }

    let cancelled = false;
    let stream: EventSource | null = null;
    let finished = false;
    let fallbackStarted = false;
    const controller = new AbortController();

    setState({
      address,
      life: null,
      progress: { stage: 'hatching', message: 'connecting to CoinGecko…', percent: 4 },
      error: null,
      loading: true,
    });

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
          signal: controller.signal,
        });
        const body = (await response.json().catch(() => ({}))) as WalletLife | { error?: string };
        if (cancelled || finished) return;
        if (!response.ok || !('hatchDate' in body)) {
          throw new Error('error' in body && body.error ? body.error : 'CoinGecko could not read this wallet right now.');
        }
        setState({
          address,
          life: body as WalletLife,
          progress: { stage: 'done', message: 'Your life is ready.', percent: 100 },
          error: null,
          loading: false,
        });
        finished = true;
      } catch (err) {
        if (cancelled || finished || (err instanceof DOMException && err.name === 'AbortError')) return;
        setState({
          address,
          life: null,
          progress: null,
          error: err instanceof Error ? err.message : 'Could not read this wallet.',
          loading: false,
        });
        finished = true;
      }
    };

    try {
      stream = new EventSource(`/api/wallet/${encodeURIComponent(address)}/stream`);
    } catch {
      void fallbackFetch();
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    stream.addEventListener('progress', (event) => {
      if (cancelled || finished) return;
      const data = parseJson<WalletProgressEvent>((event as MessageEvent).data);
      if (!data) return;
      setState((prev) => ({ ...prev, address, progress: data, loading: true, error: null }));
    });

    stream.addEventListener('result', (event) => {
      if (cancelled || finished) return;
      const data = parseJson<WalletLife>((event as MessageEvent).data);
      if (!data) return;
      setState({
        address,
        life: data,
        progress: { stage: 'done', message: 'Your life is ready.', percent: 100 },
        error: null,
        loading: false,
      });
      finish();
    });

    stream.addEventListener('error', (event) => {
      if (cancelled || finished) return;
      const data = typeof (event as MessageEvent).data === 'string'
        ? parseJson<StreamErrorPayload>((event as MessageEvent).data)
        : null;
      if (data?.error) {
        setState({ address, life: null, progress: null, error: data.error, loading: false });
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
      controller.abort();
      stream?.close();
    };
  }, [address, attempt]);

  const matched = state.address === address;
  return {
    life: matched ? state.life : null,
    progress: matched ? state.progress : address ? { stage: 'hatching', message: 'connecting to CoinGecko…', percent: 4 } : null,
    loading: matched ? state.loading : Boolean(address),
    error: matched ? state.error : null,
    reset,
  };
}
