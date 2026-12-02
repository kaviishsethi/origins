# Origins

**Solana, A Natural History.** Walk through Solana's whole life, then your wallet's, in a world built from live
CoinGecko data.

A gecko walks through the history of life on Earth, and the ground under its feet is SOL's real price. Rules detect the
eras from the data (the FTX crash is the asteroid, the all-time high is the summit), so the story comes out of
CoinGecko's numbers. Then your own egg lands on that ground on the day of your first transaction, and your gecko walks
your eras to today, ending in a share card.

Built for the Analytics, Data & Media track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).

**Read first:** [docs/VISION.md](docs/VISION.md) is the source of truth for the goal, the vision and the solution.
[GLOSSARY.md](GLOSSARY.md) holds the words the product and the code share. Ideas, decisions and the roadmap are tracked
in the [Origins HQ](https://app.notion.com/p/429edb4e40de8187a028ed49231ec76b) in Notion.

## What's here

| Part | What it does | Where |
| --- | --- | --- |
| **Web app** | The world, Solana's life and your wallet's life (placeholder until the renderer) | `web/src/` |
| **API** | Every CoinGecko call, cached; the key never reaches the browser ([ADR 0001](docs/adr/0001-the-key-stays-on-the-server.md)) | `server/src/` |
| **Rules** | Era detection, fossils and personas, shared by server and browser | `shared/` |
| **Art** | The gecko and every creature, plant and prop, as master SVGs; [docs/CHARACTER.md](docs/CHARACTER.md) is the spec | `web/src/art/` |

Two rules hold everywhere: **real data only** (no rebuilt or approximate history), and **the data decides** (every
era, creature, fossil and persona comes from a rule in `shared/`).

## Getting started

Node.js 22+ and npm.

```bash
npm install
cp server/.env.example server/.env.local   # fill in COINGECKO_API_KEY
npm start -w server                        # API on :8792
npm run dev -w web                         # web on :8793, proxies /api
```

Checks:

```bash
npm test -w server                         # offline, no key needed
npm run typecheck -w server && npm run typecheck -w web
npm run build -w web
```

## How CoinGecko's API is used

See [docs/VISION.md §4](docs/VISION.md#4-coingecko-and-solana). Data from [CoinGecko](https://www.coingecko.com).

## How Solana is used

Onchain Solana data through CoinGecko's onchain API, read-only wallet connect, and a Blink (Solana Action) that mints
the share card as a compressed NFT.
