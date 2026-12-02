# Origins: Solana, A Natural History

**+ the live Extinction Lab and the Weekly Field Dispatch.** Walk through Solana's whole life in a world built from live
CoinGecko data, see which launchpads' tokens actually survive, and take home the data.

- **Solana's life.** A gecko walks through the history of life on Earth, and the ground under its feet is SOL's real
  daily price. Rules detect the chapters from the data (the FTX crash is the asteroid, the all-time high is the
  summit), so the story comes out of CoinGecko's numbers, not out of anyone's opinion.
- **The Extinction Lab.** One launch cohort per venue (Pump.fun, PumpSwap, Raydium, Meteora, Orca): about 60 pools each,
  launched 31–45 days ago, followed from Day 1 to Day 7, Day 30 and Today with 95% margins of error. A pool counts as
  alive today only with $1k+ liquidity **and** $100+ traded in 24 h, so locked-liquidity zombies count as dead. A weekly
  snapshot builds a survival history over time.
- **The Weekly Field Dispatch.** A short note written deterministically from those numbers (the current chapter and
  the rule that cut it, top vs. bottom launchpad survival, the biggest sector move, the week-over-week shift), plus a
  four-post X thread ready to copy. No LLM: every number in it is a computed field.
- **Your Wallet's Life.** The same study applied to your own wallet: your egg lands on Solana's ground on the day of
  your first transaction, and your gecko walks the chapters you lived through, your best and worst trades and your
  graveyard of dead coins to a share card.

Built for the Analytics, Data & Media track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).
Data provided by [CoinGecko](https://www.coingecko.com/en/api).

**Read first:** [docs/VISION.md](docs/VISION.md) is the source of truth for the goal and the solution.
[GLOSSARY.md](GLOSSARY.md) holds the words the product and the code share.

## What's here

| Part | What it does | Where |
| --- | --- | --- |
| **Web app** | The world, Solana's life, the Extinction Lab, the dispatch and your wallet's life | `web/src/` |
| **API** | Every CoinGecko call, cached on disk; the key never reaches the browser ([ADR 0001](docs/adr/0001-the-key-stays-on-the-server.md)) | `server/src/` |
| **Rules** | Era detection, fossils and personas, shared by server and browser | `shared/` |
| **Art** | The gecko and every creature, plant and prop, as master SVGs ([docs/CHARACTER.md](docs/CHARACTER.md)) | `web/src/art/` |

Two rules hold everywhere: **real data only** (no rebuilt or approximate history), and **the data decides** (every
era, creature, fossil, survival rate and persona comes from a rule in code).

## Open data

| Endpoint | What you get |
| --- | --- |
| `GET /api/world` | Solana's life: daily ground, detected chapters, creatures, fossils, survival study |
| `GET /api/extinction-lab` | Per-DEX survival at Day 1 / 7 / 30 / Today, margins, real alive and fossil pools, weekly history |
| `GET /api/dispatch` | The Weekly Field Dispatch: headline, summary, four bullets, sector pulse, X thread |
| `GET /api/survival.csv` | The Extinction Lab as an RFC 4180 CSV download (one row per DEX and checkpoint) |
| `GET /api/world.json` | The whole world as a JSON download |
| `GET /api/wallet/:address` | A wallet's life (`/stream` for Server-Sent Events progress) |

The web app also offers embeddable `/embed/*` cards and 1080×1350 PNG share cards.

## How CoinGecko's API is used

Every call goes through one server module (`server/src/coingecko.ts`): a 10-request queue, retries on 429/5xx, and a
disk cache, so a burst of visitors stays far inside the Analyst plan's rate limit.

| Endpoint | What it drives |
| --- | --- |
| `/coins/solana/market_chart` | The ground (daily price), plants (24 h volume), weather (30-day volatility), chapter detection |
| `/coins/solana` | The official all-time high and low |
| `/simple/price` | The live corner label and the Today edge |
| `/coins/markets` (Solana-ecosystem categories and the global top 100) | The creatures and their habitats |
| `/coins/list?include_platform=true` | Mapping Solana mint addresses to CoinGecko coins |
| `/coins/{id}/market_chart` | Each creature's first priced day (where it is born on the ground) |
| `/coins/categories` | The dispatch's sector pulse: market cap, 24 h change, volume, share of tracked sectors |
| `/onchain/pools/megafilter` (with `dexes=`) | Launch cohorts for the survival study and the Extinction Lab, sampled by creation time, never by volume; dead pools for the fossil bed |
| `/onchain/networks/solana/pools/{address}/ohlcv/day` | Whether each cohort pool was still trading on day 1, 7 and 30 |
| `/onchain/networks/solana/new_pools` | The estimated launch rate |
| `/onchain/networks/solana/wallets/{address}/trades` and `/transfers` | A wallet's hatch date, timeline and hold times |
| `/onchain/wallets/{address}/pnl` | A wallet's best and worst trades |
| `/onchain/wallets/{address}/balances` | What a wallet holds alive today |
| `/onchain/networks/solana/tokens/multi/…`, `/pools/multi/…` | Token metadata and pool launch dates for a wallet's trades |

## How Solana is used

- **Solana onchain data** through CoinGecko's onchain API (network `solana`): pools on five Solana venues (Pump.fun,
  PumpSwap, Raydium, Meteora, Orca), their daily OHLCV, and wallet trades, transfers, PnL and balances.
- **Read-only wallet connect** through the injected Phantom, Solflare and Backpack providers, or paste any address.
  Origins never asks you to sign anything.

## Getting started

Node.js 22+ and npm.

```bash
npm install
cp server/.env.example server/.env.local   # fill in COINGECKO_API_KEY
npm start -w server                        # API on 127.0.0.1:8792
npm run dev -w web                         # web on :8793, proxies /api
```

On start the server pre-warms the world, the sample wallets, the Extinction Lab and the dispatch in the background.

Checks (offline, no key needed):

```bash
npm test -w server
npm run typecheck -w server && npm run typecheck -w web
npm run build -w web
```

### Deploying

The server binds to `127.0.0.1` by default. On a public host (Fly.io, Render, Railway), build the web app and set
`HOST=0.0.0.0`; the server then serves the built site and the API from one process:

```bash
npm run build -w web
HOST=0.0.0.0 PORT=8080 npm start -w server
```

Give `server/data/` a persistent volume: it holds the disk cache and the Extinction Lab's weekly history
(`extinction-history.json`, a few KB).
