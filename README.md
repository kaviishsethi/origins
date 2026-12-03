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
    <td width="50%"><img src="docs/screenshots/biome/death-day30.png" alt="Biome, chapter 2: a dot field of 300 sampled pools, 52 still trading at day 30"></td>
  </tr>
  <tr>
    <td align="center"><b>Solana's Life</b> · the 2021 peak as the Age of giants</td>
    <td align="center"><b>Biome · Death</b> · 300 real pools, faded as they stop trading</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/biome/survivors-venue.png" alt="Biome, chapter 3: day-30 survival by venue with 95% Wilson intervals"></td>
    <td width="50%"><img src="docs/screenshots/biome/stocks-nyse.png" alt="Biome, chapter 4: NVDAx hourly price over a week, NYSE open hours shaded"></td>
  </tr>
  <tr>
    <td align="center"><b>Biome · Who survives</b> · overlapping intervals are called out</td>
    <td align="center"><b>Biome · Tokenized equity</b> · trading while Wall Street sleeps</td>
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

### The Biome (`/lab`)

One scroll story in five chapters, one question per screen, with the data moving as you read. It is drawn in a
flat-vector, soft-gradient style (tokens as small organisms) with its own scoped theme
(`web/src/lab/story/biome.css`, `biomeTheme.ts`), so no other page changes. Every chapter has a **See the numbers**
toggle with the plain table behind it, and anything the pipeline does not measure is an empty state that says so.

1. **Born.** CoinGecko's estimated launch rate (from the spacing of the latest `/new_pools` page, an estimate, not a
   count), then a dot field of the real sample: up to 60 pools on each of Pump.fun, PumpSwap, Raydium, Meteora and
   Orca, launched 31–45 days ago, picked by creation time in four launch-hour slices, never by volume.
2. **Death.** The same dots fade at day 1, 7 and 30, then split by venue. A pool is still trading at a checkpoint only
   with $1,000+ traded in that window and on enough days since launch (3+ by day 7, 5+ by day 30). **Day 90 is not
   measured** (the pools are too young); the story says so and shows the separate 60–75-day-old group's alive-today
   share instead.
3. **Who survives.** Day-30 survival by venue, by graduation (Pump.fun bonding curve vs. PumpSwap, two separate
   samples) and by USD traded in the first two days, each with a 95% Wilson interval. Where intervals overlap the copy
   says "not distinguishable". **Starting liquidity is not available** (CoinGecko returns only today's reserves).
4. **Tokenized equity.** xStocks and other Solana RWAs: today's liquidity next to the launch sample's, a week of
   hourly prices over NYSE open and closed hours, the Solana price vs. CoinGecko's cross-venue tokenized reference,
   and tokenized stocks' share of the US equity market. The pipeline has no exchange quote for the underlying
   shares, so there is no token-vs-stock price chart.
5. **You.** One button into Wallet Wrapped.

Sampling caveat, as the story puts it: only GeckoTerminal-indexed pools can be sampled, so Pump.fun tokens that die
before indexing are missing and its real death rate is higher; every venue's sample includes a few pools for
established tokens such as SOL, USDC or xStocks (most on Orca; counted per venue). `/dispatch` and the old `?biome=` links open the story
(`?biome=rwa` on chapter 4).

**Plan:** the launch chapters use CoinGecko's onchain endpoints (megafilter, pool OHLCV), which need the paid
Analyst (`pro`) key; a demo key covers only the non-onchain endpoints.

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
| `/coins/markets?category=xstocks-ecosystem` | Tokenized stocks for the Biome's tokenized-equity chapter |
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
