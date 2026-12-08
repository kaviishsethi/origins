// The Great Filter, the Solana Stories finale: a 38-second procedural documentary drawn from one live
// /api/extinction-lab response. This file loads the data and the art, then hands the engine a
// FilmDefinition; the film itself lives in story.ts (the script), timeline.ts (the clock), render.ts
// (the picture) and score.ts (the sound).

import { useEffect, useMemo, useState } from 'react';
import type { ExtinctionLabData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { useApi } from '../../../lab/useExtinctionLab.ts';
import { FilmPlayer } from '../../engine/FilmPlayer.tsx';
import type { FilmDefinition } from '../../engine/types.ts';
import { loadAssets, type Assets } from './assets.ts';
import { drawFrame, planFilm } from './render.ts';
import { greatFilterScore } from './score.ts';
import { buildStory, type Story } from './story.ts';
import { ACTS, DURATION, buildCues } from './timeline.ts';

const ENDPOINTS = [
  ['/onchain/pools/megafilter', 'Each venue’s launch cohort: pools sampled by DEX and launch hour, sorted by creation time'],
  ['/onchain/networks/solana/pools/{address}/ohlcv/day', 'Daily volume per pool: the Day 1, Day 7 and Day 30 checks'],
  ['/onchain/networks/solana/dexes/{dex}/pools', 'Live 24 h activity across each venue’s top pools'],
] as const;

function buildFilm(story: Story, assets: Assets, lab: ExtinctionLabData): FilmDefinition {
  const plan = planFilm(story);
  return {
    id: 'great-filter',
    title: `The Great Filter: ${story.headline}`,
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, assets, plan, t, state),
    scheduleAudio: greatFilterScore(buildCues(story)),
    exportFilename: 'origins-great-filter',
    attribution: COINGECKO_ATTRIBUTION_TEXT,
    inspectContent: <Inspect story={story} lab={lab} />,
  };
}

export function GreatFilterEpisode() {
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  const story = useMemo(() => (lab.data ? buildStory(lab.data) : null), [lab.data]);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadAssets()
      .then((a) => live && setAssets(a))
      .catch((e: unknown) => live && setAssetError(e instanceof Error ? e.message : 'Could not load the art.'));
    return () => {
      live = false;
    };
  }, []);

  const film = useMemo(() => (story && assets && lab.data ? buildFilm(story, assets, lab.data) : null), [story, assets, lab.data]);
  if (film) return <FilmPlayer film={film} />;

  const error = lab.error ?? assetError ?? (lab.data && !story ? 'The response has no launch cohort to film.' : null);
  return (
    <div className="gf-player">
      <div className="gf-status" role={error ? 'alert' : 'status'}>
        <p>{error ?? 'Loading live CoinGecko data…'}</p>
        {error && lab.error && (
          <button className="gf-btn" onClick={lab.retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

function Inspect({ story, lab }: { story: Story; lab: ExtinctionLabData }) {
  return (
    <>
      <p className="gf-meta">
        Generated {new Date(lab.generatedAt).toLocaleString()} from <code>GET /api/extinction-lab</code>. Every number on screen is
        computed from this response.
      </p>
      <div className="gf-links">
        <a className="gf-btn" href="/api/survival.csv" download>
          Download CSV
        </a>
        <a className="gf-btn gf-btn-quiet" href="/api/extinction-lab" target="_blank" rel="noreferrer">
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
      <p className="gf-method">{story.method}</p>
      <h3>Computed for the film</h3>
      <pre className="gf-json">{JSON.stringify(story.inspect, null, 2)}</pre>
    </>
  );
}
