// Origins useWorldData — Phase 2B.
//
// Fetches the one cached /api/world object the server computes from CoinGecko. Clean loading,
// error and retry states: the screen shows the cosmic incubating scene while the world warms up,
// and a clear retry when it fails (docs/VISION.md §5 — the browser never sees the CoinGecko key).

import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldData } from '../../../shared/types.ts';

export interface WorldDataState {
  world: WorldData | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

export function useWorldData(): WorldDataState {
  const [world, setWorld] = useState<WorldData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch('/api/world', { headers: { accept: 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error(`The world returned ${r.status}.`);
        return r.json() as Promise<WorldData>;
      })
      .then((data) => {
        if (cancelled) return;
        setWorld(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load the world.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    if (!active.current) return;
    setAttempt((n) => n + 1);
  }, []);

  return { world, loading, error, retry };
}
