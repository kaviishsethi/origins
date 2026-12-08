// The server: one process owns the CoinGecko key, the cache and the two lives (docs/VISION.md §3).
// Everything the browser sees is JSON from this API, or the built site in production.

import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configFromEnv } from './coingecko.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { getSolLivePrice, getWorldData } from './world.ts';
import { formatWalletCsv, getWalletLife, InvalidWalletAddressError, isValidSolanaAddress, WalletNotFoundError } from './wallet.ts';
import { SAMPLE_WALLETS } from './samples.ts';
import { CHECKPOINT_RULES, formatDexEconomicsCsv, formatSurvivalCsv, getExtinctionLab } from './extinction.ts';
import { getFieldDispatch } from './dispatch.ts';
import { formatRwaCatalogCsv, querySolanaRwaCatalog } from './tokensXyz.ts';
import { formatRwaCsv, getRwaCatalog, getRwaData } from './rwa.ts';
import { getMemeHistory, getSolanaHistory } from './stories.ts';
import type { SampleWalletMeta } from '../../shared/types.ts';

export function createApp(cfg: CoinGeckoConfig): express.Express {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, coingecko: { plan: cfg.plan, keySet: Boolean(cfg.apiKey) } });
  });

  // The corner label: SOL's live price and 24 h change.
  app.get('/api/sol/price', async (_req, res) => {
    try {
      const live = await getSolLivePrice(cfg);
      res.json({ usd: live.usd, change24h: live.change24hPct, source: 'CoinGecko' });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // Solana's life: the ground, the detected eras, the creatures, the fossils and the survival study.
  app.get('/api/world', async (_req, res) => {
    try {
      res.json(await getWorldData(cfg));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // The Extinction Lab: one launch cohort per DEX, Day 1 → Today, with Wilson intervals and weekly history.
  app.get('/api/extinction-lab', async (_req, res) => {
    try {
      res.json({ ...(await getExtinctionLab(cfg)), checkpointRules: CHECKPOINT_RULES });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // Solana Stories: the biggest Solana memecoin every day since 2021, its reigns and the $1B club's hourly peaks.
  app.get('/api/stories/history', async (_req, res) => {
    try {
      res.json(await getMemeHistory(cfg));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // Solana Stories: Solana's own record (SOL's daily market cap, its daily DEX volume), for the network episodes.
  app.get('/api/stories/solana', async (_req, res) => {
    try {
      res.json(await getSolanaHistory(cfg));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // First Cities: tokenized real-world assets against TradFi, and their life on Solana.
  app.get('/api/rwa', async (_req, res) => {
    try {
      res.json(await getRwaData(cfg));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  app.get(['/api/rwa/catalog', '/api/rwa/catalog.csv'], async (req, res) => {
    const param = (key: string) => typeof req.query[key] === 'string' ? req.query[key] : undefined;
    const csv = req.path.endsWith('.csv');
    try {
      const solanaCatalog = await getRwaCatalog(cfg);
      const result = querySolanaRwaCatalog({
        q: param('q'),
        bucket: param('bucket'),
        sort: param('sort'),
        dir: param('dir'),
        limit: csv ? Infinity : Math.min(100, Math.max(1, Number.parseInt(param('limit') ?? '', 10) || 25)),
        offset: csv ? 0 : Math.max(0, Number.parseInt(param('offset') ?? '', 10) || 0),
      }, solanaCatalog);
      if (csv) {
        res.type('text/csv').attachment('solana-rwa-catalog.csv').send(formatRwaCatalogCsv(result.items));
      } else {
        res.json(result);
      }
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  app.get('/api/rwa.csv', async (_req, res) => {
    try {
      const csv = formatRwaCsv(await getRwaData(cfg));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="origins-solana-rwa-vs-tradfi.csv"');
      res.send(csv);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // The Weekly Field Dispatch, written deterministically from the world and the lab.
  app.get('/api/dispatch', async (_req, res) => {
    try {
      const [world, lab] = await Promise.all([getWorldData(cfg), getExtinctionLab(cfg)]);
      res.json(await getFieldDispatch(cfg, world, lab));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // Open data: the lab as CSV and the whole world as JSON, as downloads.
  app.get('/api/survival.csv', async (_req, res) => {
    try {
      const csv = formatSurvivalCsv(await getExtinctionLab(cfg), true);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="origins-solana-extinction-lab.csv"');
      res.send(csv);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // The DEX boards' numbers: protocol-wide volume and fees per venue (DeFiLlama), as the board shows them.
  app.get('/api/dex-economics.csv', async (_req, res) => {
    try {
      const csv = formatDexEconomicsCsv(await getExtinctionLab(cfg), new Date().toISOString());
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="origins-solana-dex-economics.csv"');
      res.send(csv);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  app.get('/api/world.json', async (_req, res) => {
    try {
      const world = await getWorldData(cfg);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="origins-solana-world.json"');
      res.send(JSON.stringify(world));
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // The three sample wallets judges can paste (docs/VISION.md §3).
  app.get('/api/samples', (_req, res) => {
    const samples: SampleWalletMeta[] = SAMPLE_WALLETS.map((wallet) => ({
      id: wallet.archetype,
      address: wallet.address,
      label: wallet.label,
      blurb: wallet.tagline,
    }));
    res.json(samples);
  });

  // Your wallet's life as CSV. Registered before the JSON route, which would otherwise take 'X.csv' as an address.
  app.get('/api/wallet/:address.csv', async (req, res) => {
    const address = req.params.address;
    if (!isValidSolanaAddress(address)) {
      res.status(400).json({ error: new InvalidWalletAddressError(address).message });
      return;
    }
    try {
      const world = await getWorldData(cfg);
      const csv = formatWalletCsv(await getWalletLife(cfg, address, world));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="origins-wallet-${address.slice(0, 8)}.csv"`);
      res.send(csv);
    } catch (err) {
      res.status(errorStatus(err)).json({ error: (err as Error).message });
    }
  });

  // Your wallet's life, as one JSON object.
  app.get('/api/wallet/:address', async (req, res) => {
    const address = req.params.address;
    if (!isValidSolanaAddress(address)) {
      res.status(400).json({ error: new InvalidWalletAddressError(address).message });
      return;
    }
    try {
      const world = await getWorldData(cfg);
      res.json(await getWalletLife(cfg, address, world));
    } catch (err) {
      res.status(errorStatus(err)).json({ error: (err as Error).message });
    }
  });

  // The same life as Server-Sent Events: progress while it hatches, then the result (stop 00, the
  // incubating scene). Reading is read-only; nothing is signed (VISION §5).
  app.get('/api/wallet/:address/stream', async (req, res) => {
    const address = req.params.address;
    if (!isValidSolanaAddress(address)) {
      res.status(400).json({ error: new InvalidWalletAddressError(address).message });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write('retry: 3000\n\n');

    let closed = false;
    req.on('close', () => {
      closed = true;
    });
    const send = (event: string, data: unknown): void => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      send('progress', { stage: 'hatching', message: 'Waking the world…', percent: 5 });
      const world = await getWorldData(cfg);
      send('progress', { stage: 'hatching', message: 'Finding your place in Solana’s life…', percent: 10 });
      const life = await getWalletLife(cfg, address, world, (event) => send('progress', event));
      send('result', life);
    } catch (err) {
      send('error', {
        error: (err as Error).message,
        status: errorStatus(err),
      });
    } finally {
      if (!closed) res.end();
    }
  });

  // Production: serve the built site and let the SPA own every non-API route.
  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  if (existsSync(join(webDist, 'index.html'))) {
    app.use(express.static(webDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(join(webDist, 'index.html'));
    });
  }

  return app;
}

function errorStatus(err: unknown): number {
  if (err instanceof InvalidWalletAddressError) return 400;
  if (err instanceof WalletNotFoundError) return 404;
  return 502;
}

/** Wallet lives cache for 15 minutes; re-warm just inside that so a sample never loads cold. */
const PREWARM_EVERY_MS = 14 * 60_000;

/**
 * Warm the world and the three sample wallets, then the Extinction Lab, First Cities, the dispatch and the Solana
 * Stories history in the background, so the first visitor (a judge) gets cache hits instead of cold multi-second
 * scans. Failures only log: a cold path still works on demand.
 */
async function prewarm(cfg: CoinGeckoConfig): Promise<void> {
  const started = Date.now();
  try {
    const world = await getWorldData(cfg);
    const results = await Promise.allSettled(SAMPLE_WALLETS.map((wallet) => getWalletLife(cfg, wallet.address, world)));
    const failed = results.filter((result) => result.status === 'rejected').length;
    console.log(`Pre-warmed the world and ${results.length - failed}/${results.length} sample wallets in ${Date.now() - started} ms`);
  } catch (err) {
    console.warn(`Pre-warm failed: ${(err as Error).message}`);
    return;
  }
  const labStarted = Date.now();
  // First Cities runs alongside the lab; the dispatch then reads both from cache.
  const rwaWarm = getRwaData(cfg).then(
    (rwa) => console.log(`Pre-warmed First Cities (${rwa.offHours.length} xStocks, ${rwa.solanaAssets.length} Solana RWAs) in ${Date.now() - labStarted} ms`),
    (err: Error) => console.warn(`First Cities pre-warm failed: ${err.message}`),
  );
  try {
    const [world, lab] = await Promise.all([getWorldData(cfg), getExtinctionLab(cfg)]);
    await rwaWarm;
    await getFieldDispatch(cfg, world, lab);
    console.log(`Pre-warmed the Extinction Lab (${lab.totalSampledPools} pools) and the dispatch in ${Date.now() - labStarted} ms`);
  } catch (err) {
    console.warn(`Extinction Lab pre-warm failed: ${(err as Error).message}`);
  }
  const storiesStarted = Date.now();
  try {
    const history = await getMemeHistory(cfg);
    console.log(`Pre-warmed the Solana Stories history (${history.universe.measured} coins to ${history.dataDate}) in ${Date.now() - storiesStarted} ms`);
  } catch (err) {
    console.warn(`Solana Stories pre-warm failed: ${(err as Error).message}`);
  }
  const solanaStarted = Date.now();
  try {
    const solana = await getSolanaHistory(cfg);
    console.log(`Pre-warmed Solana's own record (SOL to ${solana.dataDate}, DEX volume from ${solana.dex.start}) in ${Date.now() - solanaStarted} ms`);
  } catch (err) {
    console.warn(`Solana's record pre-warm failed: ${(err as Error).message}`);
  }
}

const cfg = configFromEnv();
const port = Number(process.env.PORT ?? 8792);
// Loopback by default so local dev is never exposed; HOST=0.0.0.0 for a public host (Fly.io, Render, Railway).
const host = process.env.HOST ?? '127.0.0.1';
createApp(cfg).listen(port, host, () => {
  console.log(
    `Origins API on http://${host}:${port} (CoinGecko ${cfg.plan}, key ${cfg.apiKey ? 'set' : 'missing'})`,
  );
  void prewarm(cfg);
  setInterval(() => void prewarm(cfg), PREWARM_EVERY_MS).unref();
});
