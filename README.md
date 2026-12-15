# Origins

**Solana 2026 Wrapped and seven live-data animated short films — generated deterministically from live CoinGecko, DeFiLlama, and Tokens.xyz data.**

Origins turns live Solana market and onchain data into interactive, exportable media inside a flat saturated vector cinema world: start at **Home (`/`)**, rip a **2026 Solana or Wallet Wrapped (`/wrapped`)** collector pack, watch and export **Solana Stories (`/stories`)**, 1080p `.webm`/MP4 narrated shorts tracing Solana from 2017 to 2026, and inspect or download the underlying data as CSV, JSON, or live `<iframe>` embeds.

**Live app: [origins-production-8c9b9cb3.up.railway.app](https://origins-production-8c9b9cb3.up.railway.app/)** (no keys or install needed)

Built for the Analytics, Data & Media track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).  
**Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)**

## Try it in two minutes

1. Open [**/wrapped**](https://origins-production-8c9b9cb3.up.railway.app/wrapped), rip the **Solana 2026** pack, then paste any Solana address (or connect Phantom, Solflare or Backpack read-only) to unbox that wallet's own deck.
2. Open [**/stories**](https://origins-production-8c9b9cb3.up.railway.app/stories), play an episode, and press **Inspect data** to see the exact endpoints, claim checks and raw JSON behind every line.
3. Drop the live [launchpad survival embed](https://origins-production-8c9b9cb3.up.railway.app/embed/extinction-lab) into any page, or download [`survival.csv`](https://origins-production-8c9b9cb3.up.railway.app/api/survival.csv).

## What the live data shows

Snapshot from [`/api/extinction-lab`](https://origins-production-8c9b9cb3.up.railway.app/api/extinction-lab) on December 15, 2026. The live endpoint recomputes these numbers.

- **Pump.fun and PumpSwap took 75% of the 30-day fees on 31% of the volume** across the five venues Origins tracks: Pump.fun, PumpSwap, Raydium, Meteora and Orca ($78M of fees, from DeFiLlama).
- **Few new pools last a month.** Of pools launched 31–45 days earlier, sampled by creation time from CoinGecko's megafilter, PumpSwap kept 5% and Raydium 6.7% still trading $1,000+ a day at day 30. Pump.fun bonding curves show 0%, but a curve stops trading once its token graduates to PumpSwap, so that figure measures the curve, not the token. Megafilter can drop dead pools as they age, so these rates may run high.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home-cover.png" alt="Origins Home: 4K layered flat-vector parallax cover with Home, Wrapped, and Stories navigation"></td>
    <td width="50%"><img src="docs/screenshots/wrapped-2026.png" alt="Origins 2026 Wrapped: Solana 2026 foil booster pack inside the Cosmic Collector Vault over the living 2026 price ridge"></td>
  </tr>
  <tr>
    <td align="center"><b>Home (<code>/</code>)</b> · 4K 2.5D parallax hub to Wrapped &amp; Stories</td>
    <td align="center"><b>2026 Wrapped (<code>/wrapped</code>)</b> · foil booster pack &amp; living price ridge</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/live-shorts.png" alt="Origins Solana Stories: Screening Observatory staging Episode 01 The Fastest Road on the live 60fps canvas player"></td>
    <td width="50%"><img src="docs/screenshots/stories-archive.png" alt="Origins Solana Stories Season Program: all seven episodes in a clean editorial index"></td>
  </tr>
  <tr>
    <td align="center"><b>Solana Stories (<code>/stories</code>)</b> · live 60fps narrated film player</td>
    <td align="center"><b>Season Program (<code>/stories#episodes</code>)</b> · 7 stretches of Solana’s road</td>
  </tr>
</table>

## What you can do

### Home (`/`)

An instant-loading 3-chapter 4K multi-plane 2.5D parallax showcase (`web/src/home/`, `web/src/parallax/`) under one always-visible navigation bar (`Home · Wrapped · Stories`, shared Wallet control, and Sound toggle). Introduces 2026 Wrapped with Solana's live rolling 12-month range and Solana Stories' seven-episode season before branching straight into either experience.

### 2026 Wrapped (`/wrapped`)

Lands directly inside the 4K Cosmic Collector Vault over an interactive 365-day SOL price ridge walked by Origins' Gecko (or your wallet's earned species). Shared `/?wallet=...` and `/?card=...` deep links route here automatically.

- Both packs open with an interactive Three.js foil tear. Fragments rebuild a holographic card before the first story appears. The reveal supports touch, keyboard, skip, reduced motion and optional sound.
- **Solana 2026 Pack:** 9 catalyst-first dated moments from the rolling last 12 months (price, $1T+ DEX velocity, public SOL treasuries, tokenized equities, stablecoin rails, Alpenglow finality race, and a 3D flip-able Holo finale).
- **Your Wallet Pack:** Paste any Solana address or connect read-only (Phantom, Solflare, Backpack — Origins never asks you to sign). Unbox an adaptive deck built from live CoinGecko wallet trades, transfers, PnL, and balances (with Helius coverage for wallet age, swaps, holdings and funding): first swap dial, habitat mix, best trade price ladder, verified onchain fossil graveyard, spam shield, species reveal, searchable GeckoTerminal ledger drawer, CSV export, and **Collector Studio** (4 aspect ratios × 3 card styles × 5 Origins palettes, privacy switches, 1080×1350 Holo PNG, and 1-click MP4/WebM highlight film export).

### Solana Stories (`/stories`)

Opens directly in the 4K Screening Observatory on one shared 60fps procedural HTML5 `<canvas>` + WebAudio narrated film engine (`web/src/short/engine/`) with 1-click **1080p video export** and an **`Inspect data`** slide-over (exact endpoints, claim checks, live JSON, and CSV downloads), scrolling through a horizontal beam wipe into the 7-episode Season Program:

1. **Ep 01 · 2017–22 — *The Fastest Road*** *(Live)* — It started as an idea at four in the morning. Four years later, Solana was worth $77 billion.
2. **Ep 02 · 2023 — *The Builders Stayed*** *(Live)* — When FTX collapsed, Solana's traders rushed for the exit. Many of its builders stayed anyway.
3. **Ep 03 · 2024 — *Rush Hour*** *(Live)* — Solana came back from FTX as the fastest, cheapest road in crypto. Then came rush hour.
4. **Ep 04 · 2024–25 — *The Top*** *(Live)* — Solana's biggest crowd yet came all at once. The on-ramps buckled, but the road itself never stopped.
5. **Ep 05 · 2025 — *Wall Street Moves In*** *(Live)* — Solana was built to outcompete Wall Street, and in 2025 Wall Street moved in anyway.
6. **Ep 06 · 2026 — *Busiest Ever*** *(Live)* — In 2026 Solana's road carried more than it ever had, and at its busiest, it held.
7. **Ep 07 · Today — *Still Open*** *(In production)* — The finale, on live data: did the little "beta" sign ever come down?

## Data sources, methodology & verification

Two rules hold everywhere: **real data only** (zero invented numbers) and **code reproduces the media** (every card, chart, film frame, caption, and CSV is computed deterministically from live API responses).

- **Claim-checked films:** Each Solana Stories episode verifies every spoken claim against its live `/api/stories/solana` snapshot in `story.ts` before rendering — if live data contradicts a line, the episode refuses to air stale claims instead of silently printing wrong numbers.
- **Unbiased cohort sampling & rules:** Launchpad survival cohorts are sampled by creation time (never by volume) with 95% Wilson intervals (`$10k+` liquidity and `$1k+` 24 h volume alive-today rule); wallet decks strip inbound dust spam, reconcile routed multi-hop swaps once, and verify matched-quantity PnL.
- **Automated test suite:** `npm test -w server` runs **170+ offline deterministic unit tests** covering era detection, fossil rules, Wilson bounds, RWA registry merging, wallet trade/PnL accounting, and Wrapped deck uniqueness invariants.

## Open data, embeds, and exports

| Endpoint / Route | What you get |
| --- | --- |
| [`GET /api/world`](https://origins-production-8c9b9cb3.up.railway.app/api/world) / [`/api/world.json`](https://origins-production-8c9b9cb3.up.railway.app/api/world.json) | Solana daily history, rule-detected market eras, ecosystem creatures, fossils |
| [`GET /api/stories/solana`](https://origins-production-8c9b9cb3.up.railway.app/api/stories/solana) / `/api/stories/history` | Daily SOL market cap, DEX volume, and memecoin reign timelines driving Solana Stories |
| [`GET /api/extinction-lab`](https://origins-production-8c9b9cb3.up.railway.app/api/extinction-lab) / [`/api/survival.csv`](https://origins-production-8c9b9cb3.up.railway.app/api/survival.csv) | Launchpad survival cohorts (Day 1 / 7 / 30 / Today), 95% Wilson margins, alive & fossil pools |
| [`GET /api/dex-economics.csv`](https://origins-production-8c9b9cb3.up.railway.app/api/dex-economics.csv) | Protocol-wide Solana DEX volume, fees, and effective fee rates |
| [`GET /api/rwa`](https://origins-production-8c9b9cb3.up.railway.app/api/rwa) / [`/api/rwa.csv`](https://origins-production-8c9b9cb3.up.railway.app/api/rwa.csv) / [`/api/rwa/catalog`](https://origins-production-8c9b9cb3.up.railway.app/api/rwa/catalog) | Tokenized assets vs. TradFi scale, 168 h NYSE off-hours trading, Solana RWA catalog & gold history |
| `GET /api/wallet/:address` (`/stream`, `.csv`) | A wallet's live history, PnL, verified fossils, persona, and survival benchmark |
| [`/embed/extinction-lab`](https://origins-production-8c9b9cb3.up.railway.app/embed/extinction-lab), [`/embed/rwa`](https://origins-production-8c9b9cb3.up.railway.app/embed/rwa), `/embed/era/:id` | Self-updating frameless `<iframe>` cards for writers and newsletters |
| In-app exports | 1080p `.webm`/MP4 narrated shorts & Wrapped highlight films, 1080×1350 Holo PNG collector cards |

## How CoinGecko API is used

Every CoinGecko call goes through one server module ([`server/src/coingecko.ts`](server/src/coingecko.ts)): a 10-request concurrency queue, retries on 429/5xx, and a disk cache. The API key never reaches the browser ([ADR 0001](docs/adr/0001-the-key-stays-on-the-server.md)). DeFiLlama, Tokens.xyz, and Helius enrich protocol-wide DEX fees/TVL, the verified Solana RWA registry, and wallet gateway/funding analytics where pool endpoints cap per-venue depth.

| CoinGecko Endpoint | What it drives |
| --- | --- |
| `/coins/solana/market_chart`, `/coins/solana`, `/simple/price` | SOL daily history, ATH/ATL, live price, rule-detected eras, Solana Stories & Wrapped charts |
| `/coins/markets`, `/coins/list?include_platform=true`, `/coins/{id}/market_chart` | Ecosystem tokens, SPL mint mapping, xStocks hourly 7-day charts |
| `/coins/categories`, `/companies/public_treasury/solana` | Sector market caps, public SOL treasuries, regulatory stablecoin slices |
| `/rwas/gold/market_chart`, `/rwas/{id}/market_chart`, `/rwas/issuers/list` | Tokenized gold strata, spot reference spread, tracked RWA issuers |
| `/onchain/pools/megafilter`, `/onchain/networks/solana/pools/{address}/ohlcv/day` | Unbiased launchpad cohorts sampled by creation time, Day 1/7/30/Today survival, alive & fossil pool receipts |
| `/onchain/networks/solana/dexes/{dex}/pools`, `/new_pools` | Live 24 h pool activity, buy/sell splits, and launch velocity |
| `/onchain/networks/solana/tokens/{mint}/info`, `/tokens/{mint}/pools`, `/tokens/multi/…`, `/pools/multi/…` | Solana RWA holders/pools, wallet token metadata, and pool launch timestamps |
| `/onchain/networks/solana/wallets/{address}/trades`, `/transfers` | Wallet hatch date, rolling 12-month activity, first swap, and hold times |
| `/onchain/wallets/{address}/pnl`, `/balances` | Wallet best/worst trades, matched ROI ladder, and live holdings |

## How Solana is used

- **Solana onchain analytics** via CoinGecko's Solana onchain endpoints (`network=solana`): unbiased launchpad cohorts across Solana venues, pool OHLCV, Solana RWA token pools and holders, and wallet trades, transfers, PnL, and balances.
- **Solana mainnet RPC** via Helius `getTransactionsForAddress` ([`server/src/helius.ts`](server/src/helius.ts)): a wallet's first successful transaction and wallet-side swaps, including its associated token accounts.
- **Read-only Solana wallet connect** via injected Phantom, Solflare, and Backpack providers, or paste any base58 Solana address (never asks to sign).

## Architecture

| Part | What it does | Where |
| --- | --- | --- |
| **Shell, Home & 2.5D Parallax** | Always-visible `Home · Wrapped · Stories` top bar, instant-loading Home showcase, 4K 3-plane parallax stage (`20` WebP layers, `2.6 MB`) | `web/src/App.tsx`, `web/src/shell/`, `web/src/home/`, `web/src/parallax/`, `web/public/parallax/` |
| **2026 Wrapped** | Foil booster pack with 3D tilt, supernova rip & cosmic portal, living 2026 price ridge, Collector Studio PNG & film export | `web/src/wrapped/` |
| **Solana Stories film engine** | Reusable 60fps Canvas player, narrated WebAudio score & cues, 1080p `.webm`/MP4 exporter, `Inspect data` drawer, 7 episodes | `web/src/short/engine/`, `web/src/short/episodes/` |
| **API server** | CoinGecko Pro + DeFiLlama + Tokens.xyz + Helius aggregation, disk cache, CSV/JSON/SSE endpoints | `server/src/` |
| **Shared rules** | Era detection, fossil rules, NYSE calendar, wallet persona scoring | `shared/` |
| **Art** | Master flat-vector SVGs for the gecko, cast, flora, and props ([docs/CHARACTER.md](docs/CHARACTER.md)) | `web/src/art/` |

Contributors: [docs/VISION.md](docs/VISION.md) is the source of truth for the product goal and roadmap, and [GLOSSARY.md](GLOSSARY.md) holds the shared vocabulary.

## Run it locally

To look around, use the [live app](https://origins-production-8c9b9cb3.up.railway.app/); no keys needed. To run your own copy you need Node.js 22+ and npm.

```bash
npm install
cp server/.env.example server/.env.local   # set COINGECKO_API_KEY and HELIUS_API_KEY
npm start -w server                        # API + built site on 127.0.0.1:8792
npm run dev -w web                         # Vite dev server (proxies /api to :8792)
```

On startup the server pre-warms `/api/world`, `/api/extinction-lab`, and `/api/rwa` in the background. Wallets are only read on request.

Offline checks (no API key required):

```bash
npm test -w server
npm run typecheck -w server && npm run typecheck -w web
npm run build -w web
```

### Wallet coverage

Wallet Wrapped reads the last 365 UTC dates. Each indexed transaction signature counts once, including routed swaps. CoinGecko supplies pool legs and pricing. Helius adds wallet-side swaps and fills gaps in priced holdings by mint. The two providers’ portfolio totals are never added together. Native SOL history is sampled weekly. It excludes staked and wrapped SOL.

The scanner follows [CoinGecko balance pages](https://docs.coingecko.com/reference/wallet-token-balances), [P&L pages](https://docs.coingecko.com/reference/wallet-pnl), and separate [trade](https://docs.coingecko.com/reference/wallet-trades) and [transfer](https://docs.coingecko.com/reference/wallet-token-transfers) cursors. [Helius transaction history](https://www.helius.dev/docs/api-reference/rpc/http/gettransactionsforaddress) dates the first successful transaction. Without it, the deck shows the earliest indexed activity it found. Older activity is sampled for context. P&L is the lifetime ledger reported by CoinGecko.

Public scans have finite page budgets. The API tracks coverage internally so the deck and CSV can skip totals and rankings that depend on missing pages. A transfer without a USD value is priced only for SOL at its daily close or canonical USDC and USDT at par. Unpriced assets and swaps can leave USD amounts incomplete. Use the deck as an activity summary.

## Deploy

One process serves the built site (`web/dist`) and the API. `server/data/` stores disk caches and survival snapshots, so mount a persistent volume there and supply `COINGECKO_API_KEY` and `HELIUS_API_KEY` as runtime secrets. Use a CoinGecko plan with wallet endpoints and check the Helius credit budget before public traffic. Each uncached wallet can require up to 53 historical balance queries plus history and metadata requests.

```bash
docker build -t origins .
docker run -p 8792:8792 -e COINGECKO_API_KEY -e HELIUS_API_KEY -v origins-data:/app/server/data origins
```

[`render.yaml`](render.yaml) is included for one-click Render deployment (health check on `/api/health`, 1 GB disk at `/app/server/data`).

---

Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)
