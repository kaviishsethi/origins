# Origins: vision and path

Updated December 4, 2026. The working home for ideas, decisions, and the roadmap is
[Origins HQ](https://app.notion.com/p/429edb4e40de8187a028ed49231ec76b) in Notion (Decisions, Ideas, and Roadmap
databases). This file is the repo’s copy of what was decided so anyone working here knows the goal without opening
Notion. When the two differ, Notion’s Decisions database wins: update this file to match.

## 1. The goal

Win the **Analytics, Data & Media** track of
[Long Tail: A CoinGecko API Hackathon on Solana](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)
(Superteam Earn, $27.31k pool).

- **Judging lens:** *"Is the insight original and accurate, and would people share it?"*
- **Judged on:** usefulness (*"Would someone use it next week?"*), CoinGecko data at work, execution, Solana integration, design and 3-minute demo.
- **Dates:** claim Analyst API plan by **Dec 12, 2026**. Submit by **Dec 15, 2026**. Winners on **Dec 22, 2026**.
- **Track rules:** a working, code-reproducible tool — not a one-off article or a reskinned Builder Kit recipe. CoinGecko API must be core; other APIs (DeFiLlama, Tokens.xyz, etc.) are welcome. Fabricated data disqualifies. Live URL, public GitHub repo, and ≤3-minute demo video required.

## 2. The unified product

**Origins** is a **live data-storytelling & media engine for Solana**: one shell, two connected experiences, one shared procedural film engine — zero dashboard clutter, zero disconnected worlds.

```
CoinGecko Pro (core)  +  DeFiLlama  +  Tokens.xyz
                    ↓
      Deterministic Rules & Data Pipelines (server/ + shared/)
                    ↓
       One Unified Shell (App.tsx · TopBar · Shared Wallet Pill)
         ├── /        2026 Wrapped (Solana 2026 + Your Wallet foil pack, Holo PNG, upcoming Wallet Film .webm)
         ├── /shorts  Live Shorts Studio (5 Solana sector shorts on one 60fps Canvas + WebAudio + .webm engine)
         └── /embed/* Live self-updating writer embeds + open CSV/JSON downloads
```

### Experience 1 · `/` — 2026 Wrapped (December Cultural & Viral Hook)
- Opens straight onto the foil booster pack (`Solana 2026` or `Your Wallet`) set over a continuous living `<WorldScene>` and interactive 2026 SOL price ridge walked by Origins' Gecko (or your wallet's species companion).
- Paste any Solana address, connect read-only (Phantom, Solflare, Backpack), or test 3 pre-warmed sample wallets.
- Adaptive deck built from live CoinGecko market & wallet trades, transfers, PnL, and balances (plus DeFiLlama, Tokens.xyz, and Helius for the weekly SOL stack, exchange and bridge gateways, and who funded the wallet), with open-air scrubbable charts, a live Alpenglow finality-cycle race, and a 3D flip-able Collector Slab finale.
- **Collector Studio & Highlight Film:** 4 formats (`9:16`, `4:5`, `1:1`, `16:9`) × 3 styles (`Holo`, `Strata`, `Specimen`) × 5 Origins palettes, privacy switches (`Hide $ amounts`, `Hide address`), live caption preview, PNG export, and **1-click MP4/WebM highlight film export** — plus the **Wallet vs. Solana Launch Survival** benchmark, searchable GeckoTerminal ledger, and funnel CTA straight into Live Shorts.

### Experience 2 · `/shorts` — Live Shorts Studio (Fast-Cadence Retention Engine)
- Reusable 60fps HTML5 `<canvas>` + synthesized WebAudio film engine (`web/src/short/engine/`) with 1-click **1080p `.webm` video export** (~12 MB with synced audio) and an **`Inspect data`** slide-over (endpoints, methodology, raw JSON, CSV).
- Fast crypto cadence (live rolling API data / 72-hour refresh cycles, not sluggish weekly reports).
- **5 Solana Sector Episodes** (scripts & deep data verification before building Ep 02–05):
  1. **Ep 01 · Launchpads & Memecoins — *The Great Filter*** *(Live prototype — upgrading from 300 pools to 2,000+ launches across hourly decay buckets + 12-month Launchpad Wars fees)*
  2. **Ep 02 · DeFi & App Economy — *Apps Eat the Chain*** *(DeFiLlama 30d app fees vs. Solana L1 + DEX volume/fee inversion + CoinGecko live pools)*
  3. **Ep 03 · Public SOL Treasuries — *Wall Street’s Underwater SOL Bet*** *(CoinGecko `/companies/public_treasury/solana` + `/public_treasury/{id}/transaction_history` vs. SOL price)*
  4. **Ep 04 · Stablecoins — *The Unbundling of USDC*** *(DeFiLlama 2-year Solana stablecoin share shift + CoinGecko regulatory compliance categories)*
  5. **Ep 05 · RWAs & Tokenized Stocks — *While Wall Street Sleeps*** *(CoinGecko xStocks 168h hourly off-hours price discovery + tokenized gold + Tokens.xyz Solana RWA registry + DeFiLlama RWA TVL)*

## 3. Principles

1. **Real data only.** Zero fabricated numbers. Every frame, caption, card, and export is reproduced by deterministic code over live API responses.
2. **Data & scripts first.** Interrogate raw API semantics, selection biases, and caveats before designing or animating any episode.
3. **CoinGecko core, best source for truth.** CoinGecko Pro anchors every experience (attributed everywhere); DeFiLlama and Tokens.xyz enrich protocol-wide fees, stablecoins, TVL, and verified Solana RWA registries with transparent source attribution.
4. **Minimalism without loss.** One clean visual brand (**Origins** — flat saturated vector cinema, warm gold & mint over deep indigo; no third-party style references in copy or docs). Heavy tables stay one click away inside `Inspect data`.
5. **The key stays on the server.** The browser never sees `COINGECKO_API_KEY` ([ADR 0001](adr/0001-the-key-stays-on-the-server.md)). Wallet connect is strictly read-only.

## 4. Roadmap to Dec 15

| Phase | Scope | Status |
| --- | --- | --- |
| 1 · Data pipeline & Wrapped | Server API proxy, disk caches, 150 tests, 2026 Solana & Wallet Wrapped foil pack | Done |
| 2 · Unified shell & immersive Wrapped | Remove 3D game/hub/Dispatch clutter; unify `/` Wrapped + `/shorts` Studio; ship living-world 2026 Wrapped, Collector Studio (4×3×5 + privacy), and MP4/WebM Wrapped Highlight Film; extract reusable `<FilmPlayer />` + Ep 01 prototype | Done |
| 3 · Data audit & 5 episode scripts | Deep-verify raw API feeds for all 5 sectors, write beat-by-beat scripts & server data contracts (including upgraded 2,000+ pool Ep 01) | Next |
| 4 · Build Ep 01–05 | Ship all 5 live sector shorts | Planned |
| 5 · Submission | Attribution audit, Render deploy, final screenshots, 3-minute demo video, submit by Dec 15 | Planned |

## 5. History of decisions

- **Dec 1, 2026:** Initial concept (Solana’s Life 2D scroll + Wallet walk + Extinction Lab & RWA Biome).
- **Dec 2–3, 2026:** Explored a 3-island Universe Hub, a Three.js 3D Living Museum (`/life`), a Blockworks-style Data Biome (`/lab`), and the foil-pack 2026 Wrapped (`/wrapped`).
- **Dec 4, 2026:** Unified into one focused product (**2026 Wrapped** at `/` + **Live Shorts** at `/shorts` on one shared procedural film engine). Scrapped the 3D game (`three`), floating-island hub, stone doors, full-page dashboard chrome, and Dispatch drawer (all preserved in git history at `c0ea83a`). Locked 5 Solana sector episodes powered by CoinGecko + DeFiLlama + Tokens.xyz, with data audit & scripting before building Episodes 02–05. Reimagined 2026 Wrapped with continuous `<WorldScene>` atmosphere, interactive 2026 price ridge + companion, open-air charts, live Alpenglow finality race, 3D flip-able Collector Slab finale, and Collector Studio (4 formats × 3 styles × 5 palettes, wallet privacy toggles, PNG + MP4/WebM highlight film export).
