// Solana Stories' history episodes: one live snapshot (the memecoins' /api/stories/history, or Solana's own
// /api/stories/solana), checked against the episode's script, then handed to the shared film engine. When the data no
// longer supports a line of the script, the stage says which line instead of playing a film that would air it.

import { useEffect, useMemo, useState } from 'react';
import type { MemeHistoryData, SolanaHistoryData } from '../../../../shared/types.ts';
import { useApi } from '../../lab/useExtinctionLab.ts';
import { loadFonts } from '../engine/assets.ts';
import { FilmPlayer } from '../engine/FilmPlayer.tsx';
import { loadVoice } from '../engine/narrated.ts';
import type { FilmDefinition } from '../engine/types.ts';

const ENDPOINTS = [
  ['/coins/markets?category=solana-meme-coins', 'Every coin in CoinGecko’s Solana Meme category, to pick the coins worth measuring'],
  ['/coins/{id}', 'Each candidate’s home chain: only Solana-native coins count'],
  ['/coins/{id}/market_chart?days=max&interval=daily', 'Each coin’s daily market cap since listing: the #1 line and its reigns'],
  ['/coins/{id}/market_chart/range', 'Hourly market caps around each peak, launch and first $1B close'],
] as const;

/**
 * One history episode: the live snapshot at `source`, the fonts and, for a narrated episode, its voice track, then the
 * film. `voice` is the track's URL; `build` gets the decoded track (null when the episode has none).
 */
export function HistoryEpisode<D = MemeHistoryData>({ build, voice, source = '/api/stories/history' }: { build: (data: D, voice: AudioBuffer | null) => FilmDefinition; voice?: string; source?: string }) {
  const api = useApi<D>(source);
  const [fonts, setFonts] = useState(false);
  const [track, setTrack] = useState<{ buffer: AudioBuffer | null; error: string | null } | null>(voice ? null : { buffer: null, error: null });

  useEffect(() => {
    let live = true;
    void loadFonts(['800 64px Outfit', '700 30px Outfit', '700 20px Outfit', '600 16px Outfit']).then(() => live && setFonts(true));
    if (voice) {
      loadVoice(voice).then(
        (buffer) => live && setTrack({ buffer, error: null }),
        (e: unknown) => live && setTrack({ buffer: null, error: e instanceof Error ? e.message : 'Could not load the narration.' }),
      );
    }
    return () => {
      live = false;
    };
  }, [voice]);

  const result = useMemo(() => {
    if (!api.data || !track || track.error) return null;
    try {
      return { film: build(api.data, track.buffer), error: null };
    } catch (e) {
      return { film: null, error: e instanceof Error ? e.message : 'This episode could not be built from the data.' };
    }
  }, [api.data, track, build]);

  if (result?.film && fonts) return <FilmPlayer film={result.film} />;
  const error = api.error ?? track?.error ?? result?.error ?? null;
  return (
    <div className="gf-player">
      <div className="gf-status" role={error ? 'alert' : 'status'}>
        <p>{error ?? 'Loading live CoinGecko data…'}</p>
        {api.error && (
          <button className="gf-btn" onClick={api.retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/** The Inspect panel every history episode shares: where the numbers come from, the rules, and what the film used. */
export function HistoryInspect({ history, facts }: { history: MemeHistoryData; facts: unknown }) {
  return (
    <>
      <p className="gf-meta">
        Generated {new Date(history.generatedAt).toLocaleString()} from <code>GET /api/stories/history</code>, measuring{' '}
        {history.universe.measured} Solana-native coins of the {history.universe.listed.toLocaleString()} in CoinGecko’s Solana Meme
        category. Every number on screen is computed from this response.
      </p>
      <div className="gf-links">
        <a className="gf-btn gf-btn-quiet" href="/api/stories/history" target="_blank" rel="noreferrer">
          Raw JSON
        </a>
      </div>
      <h3>CoinGecko endpoints</h3>
      <ul className="gf-endpoints">
        {ENDPOINTS.map(([path, what]) => (
          <li key={path}>
            <code>{path}</code>
            <span>{what}</span>
          </li>
        ))}
      </ul>
      <h3>Method</h3>
      <p className="gf-method">{history.method}</p>
      <h3>Computed for the film</h3>
      <pre className="gf-json">{JSON.stringify(facts, null, 2)}</pre>
    </>
  );
}

const SOLANA_ENDPOINTS = [
  ['CoinGecko /coins/solana/market_chart?days=max&interval=daily', 'SOL’s daily market cap: its 2021 peak, its bottom and the day it passed its old record'],
  ['DeFiLlama /overview/dexs/solana', 'Solana’s daily DEX volume: how busy the road is each day, and its quietest and busiest months'],
] as const;

/** The Inspect panel for episodes told from Solana's own record. */
export function SolanaInspect({ data, facts }: { data: SolanaHistoryData; facts: unknown }) {
  return (
    <>
      <p className="gf-meta">
        Generated {new Date(data.generatedAt).toLocaleString()} from <code>GET /api/stories/solana</code>, with data through{' '}
        {data.dataDate}. Every number on screen is computed from this response; the news on the phone is pinned to its
        reporting, under <code>news</code> below.
      </p>
      <div className="gf-links">
        <a className="gf-btn gf-btn-quiet" href="/api/stories/solana" target="_blank" rel="noreferrer">
          Raw JSON
        </a>
      </div>
      <h3>Endpoints</h3>
      <ul className="gf-endpoints">
        {SOLANA_ENDPOINTS.map(([path, what]) => (
          <li key={path}>
            <code>{path}</code>
            <span>{what}</span>
          </li>
        ))}
      </ul>
      <h3>Method</h3>
      <p className="gf-method">{data.method}</p>
      <h3>Computed for the film</h3>
      <pre className="gf-json">{JSON.stringify(facts, null, 2)}</pre>
    </>
  );
}
