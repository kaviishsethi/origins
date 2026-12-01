import { useEffect, useState } from 'react';
import { ERA_RULES } from '../../shared/eras.ts';

// Placeholder until the renderer (Roadmap, phase 2). Proves the web → /api → CoinGecko path works.
export function App() {
  const [price, setPrice] = useState<string>('…');

  useEffect(() => {
    fetch('/api/sol/price')
      .then((r) => r.json())
      .then((b) => setPrice(b.usd ? `$${b.usd.toFixed(2)} (${b.change24h.toFixed(1)}% 24h)` : b.error))
      .catch((e) => setPrice(String(e)));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>GeckoGraphica: Solana, A Natural History</h1>
      <p>SOL now: {price}</p>
      <p>{ERA_RULES.length} era rules loaded.</p>
      <p style={{ fontSize: 12, opacity: 0.7 }}>Data from CoinGecko</p>
    </main>
  );
}
