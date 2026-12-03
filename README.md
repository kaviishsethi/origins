# Origins: Solana, A Natural History

Walk through Solana's whole life, explore two walkable worlds of live onchain evidence, then walk your own wallet's
life, all in a world built from live CoinGecko data. Every chapter, survival rate and sentence comes from a rule over
real numbers, and every view can be taken home as CSV, JSON, an embed or a PNG card.

Built for the Analytics, Data & Media track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).
**Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)**

**Read first:** [docs/VISION.md](docs/VISION.md) is the source of truth for the goal and the solution.
[GLOSSARY.md](GLOSSARY.md) holds the words the product and the code share.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/solana-life-giants.png" alt="Solana's Life: the gecko reaches the Age of giants, SOL's $258.93 peak on 7 Nov 2021"></td>
    <td width="50%"><img src="docs/screenshots/biome/pump-01-launch-day.png" alt="Biome Pump.fun descent: the swarm of 18.68 million tokens thins as the launch-day dead settle on a ledge"></td>
  </tr>
  <tr>
    <td align="center"><b>Solana's Life</b> · the 2021 peak as the Age of giants</td>
    <td align="center"><b>Biome · Pump.fun</b> · 18.68M tokens, the launch-day dead on their ledge</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/biome/pump-02-day30-check.png" alt="Biome Pump.fun descent at day 28: 92% gone by day 30, beside our own live check of 60 launches with a 95% Wilson interval"></td>
    <td width="50%"><img src="docs/screenshots/biome/rwa-07-clock-share.png" alt="Biome RWA story: share of each tokenized stock's price movement while the NYSE was closed"></td>
  </tr>
  <tr>
    <td align="center"><b>Biome · Pump.fun</b> · the study beside our own live check</td>
    <td align="center"><b>Biome · RWAs</b> · trading while Wall Street sleeps</td>
  </tr>
</table>

## What you can do

### Solana's Life (`/`)

A gecko walks through the history of life on Earth, and the ground under its feet is SOL's real daily close from
CoinGecko's history (2020-04-10 to today). Rules cut the walk into **11 data-driven chapters**: the FTX crash is the
asteroid, the peak is the summit, and a new crash or high makes a new chapter on its own.

- **Show the rules:** six sliders move the chapter thresholds (crash depth and window, the decline line, ice age
  length, the Cambrian surge, the shortest chapter) and the world re-cuts itself live.
- **Field Notes** for every chapter (return, drawdown, days, best and worst week), exportable as a PNG card or embed.
- **Play film:** one click (or `Space`) auto-plays the walk with documentary pacing; any manual step pauses it.

### The Biome (`/lab`, `/lab?biome=dex`)

Two separate scroll stories with the data moving as you read. They share one styling
(flat vector, soft gradients, tokens as small organisms) and differ in theme: a deep-blue city for real-world assets,
a plum night for launches. The theme is scoped to the Biome (`web/src/lab/story/biome.css`, `biomeTheme.ts`), so no
other page changes. Each home door opens its own story, and each story ends with a link to the other. Every chapter
has a **See the numbers** button on its graphic that opens a drawer with the tables behind it, and anything the
pipeline does not measure is an empty state that says so. Data credit sits in the header and footer, not on every chart.
In the RWA story each chapter's graphic fills the screen behind its text, over a city skyline that pans as you
scroll; bars grow, lines draw and dot fields morph between steps.

**Real-world assets** (`/lab`, also `?biome=rwa`):

1. **Scale.** Each tokenized class (stablecoins, private credit, treasuries, gold, stocks) against its traditional
   market, as discs with areas to scale.
2. **On Solana.** Registered RWA tokens by kind, value locked in RWA protocols on Solana (DeFiLlama), and the
   market cap of tokens minted on Solana (Solana supply only).
3. **Holders.** Holder counts, the share owned by each token's top 10 holders, and 24 h Solana volume.
4. **Clock.** A week of hourly xStock prices over NYSE open and closed hours, and each stock's share of price movement
   while the exchange was closed against the share of hours it was closed. The data has no exchange quote for the
   underlying shares, so there is no token-vs-stock chart; the only comparison is against the token's cross-venue price.
5. **Gold.** A year of tokenized gold: market cap, then the ounces behind it (market cap ÷ price) against the price.

**Pump.fun** (`/lab?biome=dex`, also `?biome=launchpads`) is one continuous descent, not a set of steps: scrolling
moves a camera down a shaft where every screen is more time since launch. A swarm of dots holds all 18.68 million
tokens that launched on Pump.fun from 14 Jan 2024 to 18 Jun 2026 (one dot per 10,000; 20,000 on a phone). At each
lifespan bucket's ledge (launch day, day 1, days 2–3 … days 61–90) that bucket's dots drop out of the swarm and settle
on the ledge, so the pile sizes are the counts; the depth gauge reads the day and the share still trading. About 1 in
100 graduates and leaves through a side tunnel. What reaches the bottom is the 4.6% that traded past day 90, then the
last year's Pump.fun and PumpSwap fees (DeFiLlama) fall as gold grains, one per $1 million, into a mound on the floor.

- **Lifespans** are CoinGecko Research's study ([The Average Lifespan of Pump.fun Memecoins Is Less Than a
  Day](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)), copied verbatim into
  `web/src/lab/story/pumpResearch.ts`. It measures days from creation to a token's last bonding-curve trade, so a
  graduate counts as an early death and the 90+ share is understated; the page says both.
- **Our own check, live**: the CoinGecko onchain sample of the last month's Pump.fun and PumpSwap launches, with a
  stricter rule ($1,000+ traded on a day around day 30) and a 95% Wilson interval, shown beside the study at day 30.
  The numbers drawer holds the full study table, the live check (day 1, 7, 30) and the fees.
- The story ends with one button into Wallet Wrapped and a link to the RWA story.

**Plan:** the live check uses CoinGecko's onchain endpoints (megafilter, pool OHLCV), which need the paid Analyst
(`pro`) key; a demo key covers only the non-onchain endpoints. `/dispatch` opens the RWA story.

**The Weekly Field Dispatch** (`/api/dispatch`) is still served as JSON: a deterministic note (no LLM, every number
a computed field) and a four-post X thread ending in CoinGecko attribution. The Biome story does not show it.

### Your Wallet's Life (`/wallet`)

Paste any address, connect read-only (Phantom, Solflare, Backpack; Origins never asks you to sign), or try one of
three pre-warmed sample wallets. Your egg lands on Solana's ground on the day of your first transaction and your gecko
walks **11 stops** to today: your first creature, the chapters you lived through, your habitat, best and worst trades
(matched-price ROI), your graveyard (each fossil verified onchain), your hold time, your species and what's alive
today. It closes with a **Wallet vs. Solana Launch Survival** benchmark, a 1080×1350 PNG share card and a full CSV
export. A **Ledger & compare** drawer slides over any stop: a searchable ledger of every living and fossil token, each
linked to GeckoTerminal, and a side-by-side comparison against the three sample-wallet archetypes.

## Open data, embeds and exports

| Endpoint | What you get |
| --- | --- |
| `GET /api/world` | Solana's life: daily ground, detected chapters, creatures, fossils, survival study |
| `GET /api/world.json` | The whole world as a JSON download |
| `GET /api/extinction-lab` | Per-DEX survival at Day 1 / 7 / 30 / Today with Wilson intervals, the first-two-days volume cut, 24 h usage, alive and fossil pools, weekly history |
| `GET /api/survival.csv` | The Biome's launch survival as an RFC 4180 CSV (one row per DEX and checkpoint) |
| `GET /api/rwa` | Tokenized assets: TradFi scale, off-hours trading, RWA holders and traders, gold strata, issuers |
| `GET /api/rwa.csv` | The tokenized-asset feed as CSV |
| `GET /api/dispatch` | The Weekly Field Dispatch: headline, summary, bullets, sector pulse, X thread |
| `GET /api/wallet/:address` | A wallet's life (`/stream` for Server-Sent Events progress) |
| `GET /api/wallet/:address.csv` | A wallet's life as CSV |
| `/embed/extinction-lab`, `/embed/rwa`, `/embed/era/:id` | Embeddable cards for a site or a post |

The analytical views also export publication-ready 1200×675 PNG cards.

## How CoinGecko's API is used

Every call goes through one server module (`server/src/coingecko.ts`): a 10-request queue, retries on 429/5xx and a
disk cache, so a burst of visitors stays far inside the Analyst plan's rate limit. The key never reaches the browser
([ADR 0001](docs/adr/0001-the-key-stays-on-the-server.md)).

| Endpoint | What it drives |
| --- | --- |
| `/coins/solana/market_chart` | The ground (daily close), plants (24 h volume), weather (30-day volatility), chapter detection |
| `/coins/solana` | The official all-time high and low |
| `/simple/price` | The live corner label and the Today edge |
| `/coins/markets` (Solana-ecosystem categories, the global top 100) | The creatures and their habitats |
| `/coins/markets?category=xstocks-ecosystem` | Tokenized stocks for the Biome RWA story |
| `/coins/list?include_platform=true` | Mapping Solana mint addresses to CoinGecko coins |
| `/coins/{id}/market_chart` | Each creature's first priced day; tokenized stocks' hourly week |
| `/coins/categories` | The dispatch's sector pulse; tokenized-asset market caps for the Biome's scale comparison |
| `/rwas/gold/market_chart` | Tokenized gold's price and 90-day market cap strata |
| `/rwas/issuers/list` | The RWA issuers in the `/api/rwa` feed |
| `/onchain/pools/megafilter` (with `dexes=`) | Launch cohorts per venue, sampled by creation time, never by volume; dead pools for the fossil bed |
| `/onchain/networks/solana/pools/{address}/ohlcv/day` | Whether each cohort pool still traded on day 1, 7 and 30 |
| `/onchain/networks/solana/dexes/{dex}/pools` | Each venue's live 24 h swaps, traders, volume and buy/sell split |
| `/onchain/networks/solana/new_pools` | The estimated launch rate |
| `/onchain/networks/solana/tokens/{mint}/info`, `/tokens/{mint}/pools` | Holders and traders of Solana RWA tokens |
| `/onchain/networks/solana/wallets/{address}/trades`, `/transfers` | A wallet's hatch date, timeline and hold times |
| `/onchain/wallets/{address}/pnl` | A wallet's best and worst trades |
| `/onchain/wallets/{address}/balances` | What a wallet holds alive today |
| `/onchain/networks/solana/tokens/multi/…`, `/pools/multi/…` | Token metadata and pool launch dates for a wallet's trades |

## How Solana is used

- **Solana onchain data** through CoinGecko's onchain API (network `solana`): pools and live usage on five Solana
  venues, their daily OHLCV, Solana RWA token holders and traders, and wallet trades, transfers, PnL and balances.
- **Read-only wallet connect** through the injected Phantom, Solflare and Backpack providers, or paste any address.

## What's here

| Part | What it does | Where |
| --- | --- | --- |
| **Web app** | Solana's life, the Biome story, Wrapped and your wallet's life, embeds | `web/src/` |
| **API** | Every CoinGecko call, cached on disk | `server/src/` |
| **Rules** | Chapter detection, fossils and personas, shared by server and browser | `shared/` |
| **Art** | The gecko and every creature, plant and prop, as master SVGs ([docs/CHARACTER.md](docs/CHARACTER.md)) | `web/src/art/` |

Two rules hold everywhere: **real data only** (no rebuilt or approximate history), and **the data decides** (every
chapter, creature, fossil, survival rate and persona comes from a rule in code).

## Run it locally

Node.js 22+ and npm.

```bash
npm install
cp server/.env.example server/.env.local   # fill in COINGECKO_API_KEY
npm start -w server                        # API on 127.0.0.1:8792
npm run dev -w web                         # web on :8793, proxies /api
```

On start the server pre-warms the world, the sample wallets, the lab and the dispatch in the background.

Checks (offline, no key needed):

```bash
npm test -w server
npm run typecheck -w server && npm run typecheck -w web
npm run build -w web
```

## Deploy

One process serves the built site and the API. `server/data/` holds the disk cache and the weekly snapshots
(`extinction-history.json`), so give it a persistent volume. No secret is baked into the image: pass
`COINGECKO_API_KEY` at runtime.

**Docker:**

```bash
docker build -t origins .
docker run -p 8792:8792 -e COINGECKO_API_KEY=… -v origins-data:/app/server/data origins
```

**Render:** [`render.yaml`](render.yaml) is a one-click Blueprint (Docker web service, health check on
`/api/health`, 1 GB disk at `/app/server/data`). Create it from the repo and set `COINGECKO_API_KEY` when prompted.

**Anywhere else** (Fly.io, Railway): `npm run build -w web`, then `HOST=0.0.0.0 PORT=8080 npm start -w server`.

---

Data provided by CoinGecko · [coingecko.com/en/api](https://www.coingecko.com/en/api)
