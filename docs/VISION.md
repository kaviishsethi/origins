# Origins: vision and path

Updated December 15, 2026. The working home for ideas, decisions, and the roadmap is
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
- **Track rules:** a working, code-reproducible tool — not a one-off article or a reskinned Builder Kit recipe. CoinGecko API must be core; other APIs (DeFiLlama, Tokens.xyz, Helius, etc.) are welcome. Fabricated data disqualifies. Live URL, public GitHub repo, and ≤3-minute demo video required.

## 2. The unified product

**Origins** is a **live data-storytelling & media engine for Solana**: one always-visible navigation shell (`Home · Wrapped · Stories`), one flat saturated vector cinema world rendered across 4K multi-plane 2.5D parallax stages, two connected experiences, and one shared procedural film engine — zero dashboard clutter, zero disconnected worlds.

```
CoinGecko Pro (core)  +  DeFiLlama  +  Tokens.xyz  +  Helius
                    ↓
      Deterministic Rules & Data Pipelines (server/ + shared/)
                    ↓
     One Unified Shell (App.tsx · TopBar · Shared Wallet Pill)
       ├── /                 Home (3-chapter 4K 2.5D parallax showcase branching to Wrapped & Stories)
       ├── /wrapped          2026 Wrapped (Cosmic Collector Vault foil pack, living ridge, Collector Studio)
       ├── /stories[/<slug>] Solana Stories (7-episode narrated season on one 60fps Canvas + WebAudio engine)
       └── /embed/*          Live self-updating writer embeds + open CSV/JSON downloads
```

### Entry · `/` — Home
- Loads immediately without waiting on `/api/world` incubation, opening onto a monumental Z-sandwiched `ORIGINS` 4K flat-vector parallax cover (`web/src/home/`, `web/src/parallax/`) with a quiet scroll cue and always-visible `Home · Wrapped · Stories` top navigation.
- Scrolls through two dedicated preview chapters (**2026 Wrapped** with live rolling 12-month SOL price span, and **Solana Stories** with the 7-episode season overview) with direct doors to `/wrapped`, wallet scanning, `/stories`, and `/stories#episodes`.

### Experience 1 · `/wrapped` — 2026 Wrapped (Cultural & Viral Hook)
- Lands straight inside the 4K Cosmic Collector Vault on the foil booster pack (`Solana 2026` or `Your Wallet`) over the interactive 2026 SOL price ridge walked by Origins' Gecko (or your wallet's earned species). Shared `/?wallet=` and `/?card=` links route here automatically.
- Both packs open with an interactive Three.js foil tear. Fragments rebuild a holographic card before the first story appears. The reveal supports touch, keyboard, skip, reduced motion and optional sound.
- Paste any Solana address or connect read-only with Phantom, Solflare, or Backpack.
- Adaptive deck built from live CoinGecko market & wallet trades, transfers, PnL, and balances (plus DeFiLlama, Tokens.xyz, and Helius), with open-air scrubbable charts, a live Alpenglow finality-cycle race, and a 3D flip-able Collector Slab finale.
- **Collector Studio & Highlight Film:** 4 formats (`9:16`, `4:5`, `1:1`, `16:9`) × 3 styles (`Holo`, `Strata`, `Specimen`) × 5 Origins palettes, privacy switches (`Hide $ amounts`, `Hide address`), live caption preview, PNG export, and **1-click MP4/WebM highlight film export** — plus the searchable GeckoTerminal ledger and funnel CTA straight into Solana Stories.

### Experience 2 · `/stories` — Solana Stories (Ongoing Media & Retention Engine)
- Lands directly in the 4K Screening Observatory on one reusable 60fps HTML5 `<canvas>` + narrated WebAudio film engine (`web/src/short/engine/`) with 1-click **1080p `.webm`/MP4 video export** and an **`Inspect data`** slide-over (endpoints, claim verification, raw JSON, CSV), scrolling cleanly into the Season Program (`#episodes`), a poster grid with each episode's runtime.
- **Seven-Episode Season (2017 to Today):**
  1. **Ep 01 · 2017–22 — *The Fastest Road*** *(Live)* — Solana's 4 a.m. clock idea to $77B.
  2. **Ep 02 · 2023 — *The Builders Stayed*** *(Live)* — Post-FTX survival and builder retention.
  3. **Ep 03 · 2024 — *Rush Hour*** *(Live)* — Solana's return, memecoin flood, and congestion fixes.
  4. **Ep 04 · 2024–25 — *The Top*** *(Live)* — Peak crowd load and on-ramp pressure.
  5. **Ep 05 · 2025 — *Wall Street Moves In*** *(Live)* — TradFi treasuries, ETFs, and tokenized stocks.
  6. **Ep 06 · 2026 — *Busiest Ever*** *(Live)* — Record non-vote traffic, the 29% near miss, and Alpenglow.
  7. **Ep 07 · Today — *Still Open*** *(Live)* — Live-data finale on mainnet's "beta" sign.

## 3. Principles

1. **Real data only.** Zero fabricated numbers. Every frame, caption, card, and export is reproduced by deterministic code over live API responses, and each narrated episode verifies its spoken claims against live data before airing.
2. **Data & scripts first.** Interrogate raw API semantics, selection biases, and caveats before designing or animating any episode.
3. **CoinGecko core, best source for truth.** CoinGecko Pro anchors every experience (attributed everywhere); DeFiLlama, Tokens.xyz, and Helius enrich protocol-wide fees, stablecoins, TVL, verified Solana RWA registries, and wallet flows with transparent source attribution.
4. **Minimalism without loss.** One clean visual brand (**Origins** — flat saturated vector cinema, warm gold & mint over deep indigo; no third-party style references in copy or docs). Heavy tables stay one click away inside `Inspect data`.
5. **The key stays on the server.** The browser never sees `COINGECKO_API_KEY` ([ADR 0001](adr/0001-the-key-stays-on-the-server.md)). Wallet connect is strictly read-only.

## 4. Roadmap to Dec 15

| Phase | Scope | Status |
| --- | --- | --- |
| 1 · Data pipeline & Wrapped | Server API proxy, disk caches, 180+ offline tests, 2026 Solana & Wallet Wrapped foil pack | Done |
| 2 · Unified shell & immersive Wrapped | Remove 3D game/hub/Dispatch clutter; ship Collector Studio (4×3×5 + privacy), MP4/WebM highlight film, and reusable `<FilmPlayer />` | Done |
| 3 · Solana Stories 7-episode season | Build narrated 60fps episodes Ep 01–07 on live `/api/stories/solana` & `/api/stories/history` pipelines + audio/export engine | Done (Ep 01–07 live) |
| 4 · 4K 2.5D parallax & clean navigation | Dedicated Home (`/`), direct-entry `/wrapped` & `/stories`, always-visible `Home · Wrapped · Stories` TopBar, 20 flat-vector 4K layers (`2.6 MB`), upgraded booster-pack unwrapping, WCAG contrast QA & UI unslop pass | Done |
| 5 · Submission | Complete Ep 07 finale, public deploy, final attribution audit, 3-minute demo video, submit by Dec 15 | Done: Ep 07 live, deployed on [Railway](https://origins-production-8c9b9cb3.up.railway.app/), demo video submitted |

## 5. History of decisions

- **Dec 1, 2026:** Initial concept (Solana's Life 2D scroll + Wallet walk + Extinction Lab & RWA Biome).
- **Dec 2–3, 2026:** Explored a 3-island Universe Hub, a Three.js 3D Living Museum (`/life`), a Blockworks-style Data Biome (`/lab`), and the foil-pack 2026 Wrapped (`/wrapped`).
- **Dec 4, 2026:** Unified into one focused product (**2026 Wrapped** + **Solana Stories** on one shared procedural film engine). Scrapped the 3D game (`three`), floating-island hub, stone doors, full-page dashboard chrome, and Dispatch drawer (all preserved in git history at `c0ea83a`). Shipped Collector Studio (4 formats × 3 styles × 5 palettes, wallet privacy toggles, PNG + MP4/WebM highlight film export).
- **Dec 5–8, 2026:** Evolved Solana Stories into a cohesive 7-episode chronological narrated season (*The Fastest Road* through *Still Open*, Ep 01–06 live with claim-checked scripts, synthesized WebAudio scores, and voice tracks). Reimagined the web shell with a shared 4K multi-plane 2.5D flat-vector parallax stage (20 custom WebP layers matching Origins' art bible), upgraded the Wrapped booster-pack unwrapping sequence, and separated the site into three direct routes (`/` Home, `/wrapped` 2026 Wrapped, `/stories` Solana Stories) under one always-visible `Home · Wrapped · Stories` navigation bar.
- **Dec 9–15, 2026:** Shipped Ep 07 *Still Open* and rebuilt Eps 03–06 so no episode re-stages another's beats. Opened both Wrapped packs with an interactive Three.js foil reveal, removed curated sample wallets, and reconciled Helius and CoinGecko wallet history, with coverage checks that skip unsupported totals. Turned the Season Program into a poster grid with runtimes and deployed on [Railway](https://origins-production-8c9b9cb3.up.railway.app/).
