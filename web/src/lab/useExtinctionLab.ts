// Fetches the Extinction Lab's three feeds: the launchpad survival study (/api/extinction-lab), the
// Weekly Field Dispatch (/api/dispatch) and the First Cities RWA biome (/api/rwa).
//
// Each loads independently, so a slow or failed feed only blanks its own section, never the others. `refreshMs` re-polls quietly for embeds; a failed
// background refresh keeps the last good data on screen instead of flashing an error.

import { useCallback, useEffect, useState } from 'react';
import type { ExtinctionLabData, FieldDispatchData, RwaBiomeData } from '../../../shared/types.ts';

export interface Resource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

export function useApi<T>(path: string, refreshMs = 0): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const load = (background: boolean) => {
      if (!background) {
        setLoading(true);
        setError(null);
      }
      fetch(path, { headers: { accept: 'application/json' } })
        .then((r) => {
          if (!r.ok) throw new Error(`${path} returned ${r.status}.`);
          return r.json() as Promise<T>;
        })
        .then((next) => {
          if (cancelled) return;
          setData(next);
          setError(null);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled || background) return;
          setError(err instanceof Error ? err.message : `Could not load ${path}.`);
          setLoading(false);
        });
    };
    load(false);
    if (refreshMs > 0) timer = window.setInterval(() => load(true), refreshMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [path, refreshMs, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, loading, error, retry };
}

/** The First Cities biome: tokenized RWAs against TradFi, and their life on Solana. */
export function useRwaData(refreshMs = 0): Resource<RwaBiomeData> {
  return useApi<RwaBiomeData>('/api/rwa', refreshMs);
}

export function useExtinctionLab(refreshMs = 0): {
  lab: Resource<ExtinctionLabData>;
  dispatch: Resource<FieldDispatchData>;
  rwa: Resource<RwaBiomeData>;
} {
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab', refreshMs);
  const dispatch = useApi<FieldDispatchData>('/api/dispatch', refreshMs);
  const rwa = useRwaData(refreshMs);
  return { lab, dispatch, rwa };
}
