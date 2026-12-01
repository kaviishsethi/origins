import express from 'express';
import { cgGet, configFromEnv } from './coingecko.ts';

const cfg = configFromEnv();
const app = express();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, coingecko: { plan: cfg.plan, keySet: Boolean(cfg.apiKey) } });
});

// Smoke test for the key and the corner label: SOL's live price and 24 h change.
app.get('/api/sol/price', async (_req, res) => {
  try {
    const body = await cgGet<{ solana: { usd: number; usd_24h_change: number } }>(
      cfg,
      '/simple/price',
      { ids: 'solana', vs_currencies: 'usd', include_24hr_change: true },
      30_000,
    );
    res.json({ usd: body.solana.usd, change24h: body.solana.usd_24h_change, source: 'CoinGecko' });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

const port = Number(process.env.PORT ?? 8792);
app.listen(port, '127.0.0.1', () => {
  console.log(`GeckoGraphica API on http://127.0.0.1:${port} (CoinGecko ${cfg.plan}, key ${cfg.apiKey ? 'set' : 'missing'})`);
});
