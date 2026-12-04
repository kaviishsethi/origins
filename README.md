# Origins

**Solana 2026 Wrapped and live, procedural data shorts — generated from live CoinGecko, DeFiLlama, and Tokens.xyz data.**

Origins turns live Solana market and onchain data into interactive, exportable media: rip a **2026 Solana or Wallet Wrapped** collector pack, watch and export **1080p `.webm` data shorts** across Solana’s major sectors, and inspect or download the underlying data as CSV, JSON, or live `<iframe>` embeds.

Built for the Analytics, Data & Media track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).  
**Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)**

**Read first:** [docs/VISION.md](docs/VISION.md) is the source of truth for the product goal and roadmap. [GLOSSARY.md](GLOSSARY.md) holds the shared vocabulary.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/wrapped-2026.png" alt="Origins 2026 Wrapped: Solana 2026 and Your Wallet foil booster pack"></td>
    <td width="50%"><img src="docs/screenshots/live-shorts.png" alt="Origins Live Shorts Studio: five Solana sector shorts on one procedural film engine"></td>
  </tr>
  <tr>
    <td align="center"><b>2026 Wrapped (<code>/</code>)</b> · rip Solana’s pack or your wallet’s pack</td>
    <td align="center"><b>Live Shorts (<code>/shorts</code>)</b> · 5 Solana sector episodes</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/great-filter-cascade.png" alt="Episode 01: The Great Filter — 300 Solana launches decaying through Day 30"></td>
    <td width="50%"><img src="docs/screenshots/great-filter-bridge.png" alt="Episode 01: Graduation Bridge comparing Pump.fun bonding curves and PumpSwap"></td>
  </tr>
  <tr>
    <td align="center"><b>Ep 01 · The Great Filter</b> · live launch survival cascade</td>
    <td align="center"><b>Graduation Bridge</b> · Pump.fun vs. PumpSwap survival</td>
  </tr>
</table>

## What you can do

### 2026 Wrapped (`/`)

Two collector packs over one live data engine, with a persistent **Wallet Pill** in the top bar shared across the entire app:

- **Solana 2026 Pack:** 9 dated moments from the rolling last 12 months (price, DEX volume, volatility, protocol milestones, and a Holo finale).
- **Your Wallet Pack:** Paste any Solana address, connect read-only (Phantom, Solflare, Backpack — Origins never asks you to sign), or pick one of three pre-warmed sample wallets. Unbox an adaptive deck built from live CoinGecko wallet trades, transfers, PnL, and balances: first swap dial, habitat mix, best trade price ladder, verified onchain fossil graveyard, spam shield, species reveal, **Wallet vs. Solana Launch Survival** benchmark, searchable GeckoTerminal ledger drawer, CSV export, and a **1080×1350 Holo PNG share card**.

### Live Shorts (`/shorts`)

One shared 60fps procedural HTML5 `<canvas>` + WebAudio film engine (`web/src/short/engine/`) that renders live API data into scrubbable shorts with 1-click **1080p `.webm` video export** (VP9 + Opus soundtrack) and an **`Inspect data`** slide-over (exact endpoints, methodology, live JSON, and CSV downloads):

1. **Ep 01 · Launchpads & Memecoins — *The Great Filter*** *(Live)*  
   Follows unbiased Solana launch cohorts sampled by creation time (never by volume) across five venues with 95% Wilson intervals (`$10k+` liquidity and `$1k+` 24 h volume alive-today rule), real surviving and fossil pool receipts, and a Pump.fun → PumpSwap Graduation Bridge. *(Expanding next to 2,000+ launches across hourly decay buckets + 12-month Launchpad Wars fees.)*
2. **Ep 02 · DeFi & App Economy — *Apps Eat the Chain*** *(Data ready · scripting)*
3. **Ep 03 · Public SOL Treasuries — *Wall Street’s Underwater SOL Bet*** *(Data ready · scripting)*
4. **Ep 04 · Stablecoins — *The Unbundling of USDC*** *(Data ready · scripting)*
5. **Ep 05 · RWAs & Tokenized Stocks — *While Wall Street Sleeps*** *(Data ready · scripting)*

## Open data, embeds, and exports

| Endpoint / Route | What you get |
| --- | --- |
| `GET /api/world` / `/api/world.json` | Solana daily history, rule-detected market eras, ecosystem creatures, fossils |
| `GET /api/extinction-lab` / `/api/survival.csv` | Launchpad survival cohorts (Day 1 / 7 / 30 / Today), 95% Wilson margins, alive & fossil pools, weekly snapshots |
| `GET /api/dex-economics.csv` | Protocol-wide Solana DEX volume, fees, and effective fee rates |
| `GET /api/rwa` / `/api/rwa.csv` / `/api/rwa/catalog` | Tokenized assets vs. TradFi scale, 168 h NYSE off-hours trading, Solana RWA catalog & gold history |
| `GET /api/wallet/:address` (`/stream`, `.csv`) | A wallet’s live history, PnL, verified fossils, persona, and survival benchmark |
| `/embed/extinction-lab`, `/embed/rwa`, `/embed/era/:id` | Self-updating frameless `<iframe>` cards for writers and newsletters |
| In-app exports | 1080p `.webm` procedural short videos (with audio), 1080×1350 Holo PNG collector cards |

## How CoinGecko API is used

Every CoinGecko call goes through one server module ([`server/src/coingecko.ts`](server/src/coingecko.ts)): a 10-request concurrency queue, retries on 429/5xx, and a disk cache. The API key never reaches the browser ([ADR 0001](docs/adr/0001-the-key-stays-on-the-server.md)). DeFiLlama and Tokens.xyz enrich protocol-wide DEX fees/TVL and the Solana RWA registry where CoinGecko’s pool endpoints cap per-venue depth.

| CoinGecko Endpoint | What it drives |
| --- | --- |
| `/coins/solana/market_chart`, `/coins/solana`, `/simple/price` | SOL daily history, ATH/ATL, live price, rule-detected eras, Solana 2026 Wrapped charts |
| `/coins/markets`, `/coins/list?include_platform=true`, `/coins/{id}/market_chart` | Ecosystem tokens, SPL mint mapping, xStocks hourly 7-day charts |
| `/coins/categories` | Sector market caps, RWA/TradFi scale, regulatory stablecoin slices |
| `/rwas/gold/market_chart`, `/rwas/{id}/market_chart`, `/rwas/issuers/list` | Tokenized gold strata, spot reference spread, tracked RWA issuers |
| `/onchain/pools/megafilter`, `/onchain/networks/solana/pools/{address}/ohlcv/day` | Unbiased launchpad cohorts sampled by creation time, Day 1/7/30/Today survival, alive & fossil pool receipts |
| `/onchain/networks/solana/dexes/{dex}/pools`, `/new_pools` | Live 24 h pool activity, buy/sell splits, and launch velocity |
| `/onchain/networks/solana/tokens/{mint}/info`, `/tokens/{mint}/pools`, `/tokens/multi/…`, `/pools/multi/…` | Solana RWA holders/pools, wallet token metadata, and pool launch timestamps |
| `/onchain/networks/solana/wallets/{address}/trades`, `/transfers` | Wallet hatch date, rolling 12-month activity, first swap, and hold times |
| `/onchain/wallets/{address}/pnl`, `/balances` | Wallet best/worst trades, matched ROI ladder, and live holdings |

## How Solana is used

- **Solana onchain analytics** via CoinGecko’s Solana onchain endpoints (`network=solana`): unbiased launchpad cohorts across Solana venues, pool OHLCV, Solana RWA token pools and holders, and wallet trades, transfers, PnL, and balances.
- **Read-only Solana wallet connect** via injected Phantom, Solflare, and Backpack providers, or paste any base58 Solana address (never asks to sign).

## Architecture

| Part | What it does | Where |
| --- | --- | --- |
| **Web shell & Wrapped** | Unified top bar, shared wallet state, 2026 foil-pack Wrapped, Holo PNG card export | `web/src/App.tsx`, `web/src/shell/`, `web/src/wrapped/` |
| **Procedural film engine** | Reusable 60fps Canvas player, WebAudio synth, 1080p `.webm` exporter, `Inspect data` drawer, episodes | `web/src/short/engine/`, `web/src/short/episodes/` |
| **API server** | CoinGecko Pro + DeFiLlama + Tokens.xyz aggregation, disk cache, CSV/JSON/SSE endpoints | `server/src/` |
| **Shared rules** | Era detection, fossil rules, NYSE calendar, wallet persona scoring | `shared/` |
| **Art** | Master flat-vector SVGs for the gecko, cast, flora, and props ([docs/CHARACTER.md](docs/CHARACTER.md)) | `web/src/art/` |

Two rules hold everywhere: **real data only** (zero invented numbers) and **code reproduces the media** (every card, film frame, caption, and CSV comes from deterministic rules over live API responses).

## Run it locally

Node.js 22+ and npm.

```bash
npm install
cp server/.env.example server/.env.local   # set COINGECKO_API_KEY
npm start -w server                        # API + built site on 127.0.0.1:8792
npm run dev -w web                         # Vite dev server on :8793 (proxies /api)
```

On startup the server pre-warms `/api/world`, the three sample wallets, `/api/extinction-lab`, and `/api/rwa` in the background.

Offline checks (no API key required):

```bash
npm test -w server
npm run typecheck -w server && npm run typecheck -w web
npm run build -w web
```

## Deploy

One process serves the built site (`web/dist`) and the API. `server/data/` stores disk caches and survival snapshots, so mount a persistent volume there and supply `COINGECKO_API_KEY` at runtime.

```bash
docker build -t origins .
docker run -p 8792:8792 -e COINGECKO_API_KEY=… -v origins-data:/app/server/data origins
```

[`render.yaml`](render.yaml) is included for one-click Render deployment (health check on `/api/health`, 1 GB disk at `/app/server/data`).

---

Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)
