# Origins: vision and path

Agreed with the founder on December 1, 2026. The working home for ideas, decisions and the roadmap is the
[Origins HQ](https://app.notion.com/p/429edb4e40de8187a028ed49231ec76b) in Notion (Decisions, Ideas and Roadmap
databases). This file is the build's copy of what was decided, so that anyone working in the repo knows the goal without
opening Notion. When the two differ, Notion's Decisions database wins: update this file to match.

## 1. The goal

Win the **Analytics, Data & Media** track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)
(Superteam Earn, $27.31k pool).

- **Judging lens:** "Is the insight original and accurate, and would people share it?"
- **Judged on:** usefulness, CoinGecko data at work, execution, Solana integration, design and demo.
- **Dates:** claim the Analyst API plan by **Dec 12, 2026**. Submit by **Dec 15, 2026**. Winners on Dec 22, 2026.
- **Track rules that shape the build:** a working tool, not a film. Built from scratch (a Builder Kit recipe with a new
  skin is penalised). Fabricated data disqualifies. A live site and a public GitHub repo are required.

## 2. The vision

**Origins: Solana, A Natural History.** Walk through Solana's whole life, then your wallet's, in a world built
from live CoinGecko data.

A gecko walks through the history of life on Earth, and **the ground under its feet is SOL's real price**. Hills are
rallies, the crater is the FTX crash, the summit is the all-time high. Rules detect the eras from the data, so the story
comes out of CoinGecko's numbers, not out of someone's opinion. It should feel like Kurzgesagt's
"4.5 Billion Years in 1 Hour" intro: flat vector, saturated gradients, glow, a ticking corner label. Karpathy's USA Civ
trailer is the quality bar.

Then you connect your wallet (or paste an address) and your own egg lands on Solana's ground on the day of your first
transaction. Your gecko walks the same world to today: your first creature, the eras you survived, your best and worst
trades, your graveyard of dead coins, your species. It ends in a share card. It has the feel of Spotify Wrapped, told as
a walk through your own eras.

## 3. The solution

```
CoinGecko data  →  Rules                       →  One world                    →  Two lives + two worlds
price · pools ·    eras · fossils · personas ·    gecko · ground · creatures      Solana's life (/, 11 chapters)
usage · RWAs ·     survival · dispatch                                            Biome Map (/lab): Volcanic Hatchery, First Cities
wallets                                                                          Your wallet's life (/wallet, 11 stops)
                                                                                       → CSV · JSON · embeds · PNG cards
```

### Two lives, one world

Both lives use the same world, era rules, chapters and layout: **scroll on desktop (full screen), tap on phone.**

| Chapter | Solana's life | Your wallet's life |
| --- | --- | --- |
| Opener | "2,451 Days in 6 Minutes" | Your own count, e.g. "1,203 Days in 90 Seconds" |
| Hatch | Genesis, 16 Mar 2020 | Your first transaction. The egg lands on Solana's ground that day. |
| First life | First trading days, all-time low of $0.50 | Your first token |
| Eras | Detected from SOL's price | The Solana eras you lived through, your moments marked |
| Creatures | Ecosystem tokens, sized by market cap | Tokens you held, sized by position. Your habitat is your mix of categories. |
| Summit | All-time high of $293.31 | Your best trade |
| Asteroid | The FTX collapse | Your worst trade |
| Fossils | Dead Solana tokens and the survival study | Your graveyard of dead coins |
| Field notes | Stats for each era | Your hold time and your persona |
| Today | The live price, then fog | Your creatures still alive today |
| Share | Embeddable `/embed/*` cards, CSV/JSON open data | Your 1080×1350 PNG share card |

### Every visual is a metric

| On screen | Solana's life | Your wallet's life |
| --- | --- | --- |
| Ground | SOL's daily price (log scale) | The same Solana ground, from your hatch date |
| Plants | 24-hour volume | Same |
| Weather | 30-day volatility and outages | Same |
| Creatures | Ecosystem token market caps | Your tokens, sized by position |
| Fossils | Dead tokens: 95%+ below their high, or liquidity under $1k | Tokens you held that died |
| Fires | New Solana pools per week | Your buys within 24 h of a pool launch |
| Summit flag and crater | All-time high and low | Your best and worst trades |
| Corner label | Live price and change | Your day count and the current Solana era |

### Era detection (the analytics core)

Rules detect the eras; nothing is hand-picked. A new crash or high creates a new era on its own. The thresholds live in
[shared/eras.ts](../shared/eras.ts) and are tunable.

| Regime in the data | Rule | Earth era |
| --- | --- | --- |
| Before the first price | No market data | Hadean |
| Birth | First 90 days of trading | First life |
| Explosive growth | 90-day return over +500% | Cambrian |
| Volatility shock | 30-day realised volatility in the top 5% | Devonian storms |
| Peak dominance | Top-10 market cap rank and near its high | Age of giants |
| Crash | Drawdown over 80% within 60 days | Asteroid |
| Recovery | Up 3× from a cycle low | Mammals |
| New all-time high | Price above the previous all-time high | Summit |
| Long drawdown | More than 180 days below 50% of the all-time high | Ice age |

### What makes it analytics, not a one-off article

- Everything is computed from live API data on load (cached). No numbers are baked in.
- The world stays live: the Today edge grows every day.
- **Field notes** for each era: return, maximum drawdown, days, best and worst week, share of its tokens still alive.
- **The original finding, a survival study:** of the pools launched on Solana 31–45 days ago, how many were still
  trading on day 1, 7 and 30, and how many are alive today ($1k+ liquidity and $100+ traded in 24 h).
- **The Biome Map (`/lab`):** an overworld archipelago; pick an island and the camera dives into a walkable world.
  - **Volcanic Hatchery (Token Launchpads):** the survival study run per venue (Pump.fun, PumpSwap, Raydium, Meteora,
    Orca), 60 pools each with 95% margins, real alive and fossil pools, a countable 60-egg grid, each venue's live 24 h
    onchain usage (swaps, pool-level traders, volume, buy/sell) set against survival, and a weekly snapshot so survival
    is tracked over time.
  - **First Cities (RWAs vs. TradFi):** tokenized gold, stocks and stablecoins against TradFi scale (Vault Towers), a
    tokenized stock trading through NYSE closed hours (Clocktower · While Wall Street Sleeps), Solana RWA holders and
    traders (Exchange Plaza), and gold's 90-day strata with the issuers CoinGecko tracks (Gold Mint).
- **The Weekly Field Dispatch:** a deterministic note (no LLM) built from the computed facts: the current chapter and
  its rule, top vs. bottom launchpad survival with each venue's alive-today rate named, First Cities, the biggest
  organic sector move from `/coins/categories`, the week-over-week shift, and a four-post X thread ending with
  CoinGecko attribution.
- **Open data:** CSV (`/api/survival.csv`, `/api/rwa.csv`, `/api/wallet/:address.csv`), JSON (`/api/world.json`), embeds
  (`/embed/extinction-lab`, `/embed/rwa`, `/embed/era/:id`) and 1200×675 PNG cards.
- **Show the rules:** six sliders move the chapter thresholds and the world re-cuts itself live.
- **Play film:** one click (or `Space`) auto-plays Solana's life with documentary pacing.

### Your wallet's life: the stops

| # | Stop | Data |
| --- | --- | --- |
| 00 | Incubating (loading scene) | — |
| 01 | The hatch: "You hatched on 14 Mar 2021, during Solana's Cambrian." | Earliest trade or transfer |
| 02 | First meal: your first creature | First buy |
| 03 | Eras you survived | Your timeline against Solana's detected eras |
| 04 | Your habitat: "memecoin plains, 62% of your trades" | Trades grouped by category |
| 05 | Your summit (best trade) | PnL endpoint |
| 06 | Your asteroid (worst trade) | PnL endpoint |
| 07 | Your graveyard: "You've buried 23 coins." | Tokens held that are now dead |
| 08 | Diamond or paper: typical hold time | Time between buy and sell |
| 09 | Your species (persona reveal) | Persona rules |
| 10 | Alive today | Balances endpoint |
| 11 | Share card | All of the above, as a 1080×1350 PNG, beside the Wallet vs. Solana Launch Survival benchmark and a CSV export |

**Personas** (thresholds in [shared/personas.ts](../shared/personas.ts), to be tuned on real wallets): Ancient One,
Survivor, Fossil Collector, Hatchling Hunter, Fire Starter, Grazer, Shellback, Mayfly. Each scores 0 to 1; the
strongest is the reveal, the next two are trait chips. Wrapped-friendly tone: a losing persona reads as a badge of
honour, never a roast.

**For judges:** paste-address mode (no wallet needed) and three sample wallets (an old one, a degen one, a small one).

## 4. CoinGecko and Solana

- `/coins/solana/market_chart`: price, market cap, volume history (the ground, plants, weather)
- `/coins/markets?category=solana-ecosystem`: creatures and habitats
- `/coins/categories`: the dispatch's sector pulse and RWA / stablecoin scale
- `/coins/markets?category=xstocks-ecosystem`, `/coins/{id}/market_chart`: tokenized stocks for First Cities
- `/rwas/gold/market_chart`, `/rwas/issuers/list`: tokenized gold strata and issuers
- `/onchain/networks/solana/new_pools`, `/onchain/pools/megafilter` (with `dexes=` per venue), pool OHLCV: launches,
  fires, fossils, the survival study and the Volcanic Hatchery
- `/onchain/networks/solana/dexes/{dex}/pools`: each venue's live 24 h usage
- `/onchain/networks/solana/tokens/{mint}/info` and `/pools`: Solana RWA holders and traders
- `/onchain/wallets/{address}/balances`: alive today
- `/onchain/wallets/{address}/pnl`: best and worst trades
- `/onchain/networks/solana/wallets/{address}/trades`: timeline, hatch date, hold times (30-day pages)
- `/simple/price`: the live corner label

Solana: onchain data through CoinGecko's onchain API (network `solana`) across five venues and Solana RWA tokens, and read-only wallet
connect (Phantom, Solflare, Backpack) or paste-address. CoinGecko attribution wherever data is shown.

## 5. Principles

1. **Real data only.** No rebuilt, approximate or invented history. The storyboard's ground shapes before Dec 2025 are
   approximate and must never ship.
2. **The data decides.** Eras, creatures, fossils and personas come from rules over CoinGecko data. Every rule is
   visible (show-the-rules) and tunable in one place.
3. **One engine, two lives.** Anything built for Solana's life should work for a wallet's life from a different start
   date.
4. **The key stays on the server.** The browser never sees the CoinGecko key ([ADR 0001](adr/0001-the-key-stays-on-the-server.md)).
5. **Read only.** Wallet connect never asks to sign anything.
6. **Solana's life first, then the wallet's.** If time runs short, the wallet's life with paste-address only still counts.

## 6. Open questions

Tracked in Notion's Decisions database as "Open question":

- Final persona thresholds (tune on real wallets).
- The wallet's ground: Solana's price (current choice, one shared world) or the wallet's value over time?
- Which three sample wallets do judges get?
- Loading time and rate limits for busy wallets (cache, and show the incubating scene).
- How far back does the wallet trades endpoint go? The hatch depends on it.

## 7. Path

| Phase | Items |
| --- | --- |
| 1 · Data pipeline | Write the build spec · test the wallet endpoints with the key · fetch and cache pipeline · era detection into one `world.json` |
| 2 · Solana's life | Renderer (scrolling world, gecko, ground, corner label) · Kurzgesagt-style intro (six shots) · field notes, survival study, show-the-rules |
| 3 · Wallet's life | Wallet connect and paste-address · the stops · persona scoring and the eight creatures · PNG share card |
| 4 · Analytics & media | Biome Map with Volcanic Hatchery and First Cities · Weekly Field Dispatch · CSV/JSON open data · embeds and PNG cards · Play film |
| 5 · Submission | CoinGecko attribution · three sample wallets · README · Docker and Render deploy (`Dockerfile`, `render.yaml`) · live site and public repo · demo video (3 min or less) · submit by Dec 15 |

Phases 1–4 have shipped; phase 5 is in progress.

## 8. History

The earlier concept (seven museum stations plus daily "Gecko Field Dispatch" videos) was superseded on Dec 1, 2026, and
its first visual prototype was scrapped because it didn't look like a professional interactive walkthrough. The wallet
story as a separate Wrapped-style card deck was also superseded the same day: its moments are now stops on the walk.
