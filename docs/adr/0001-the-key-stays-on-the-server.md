# 0001: The CoinGecko key stays on the server

Date: 2026-12-01. Status: accepted.

## Context

The track allows a static site that calls the API with caching. But the Analyst plan key is a paid, rate-limited secret,
the wallet's life needs calls per address at request time (balances, PnL, trades), and the share flow needs a Solana
Action endpoint that a Blink client can call. A pure static site would have to ship the key to the browser.

## Decision

A small Node server (`server/`) owns every CoinGecko call, caches responses, and serves the Solana Action. The web app
(`web/`) only talks to `/api`. Pure rules (era detection, personas, fossils) live in `shared/` so the server can compute
`world.json` and the browser can re-run them for the show-the-rules toggle.

## Consequences

- The key never reaches the browser and can be rotated without a redeploy of the web app.
- One cache serves every visitor, which keeps the Analyst plan's rate limit safe during judging.
- Hosting needs a server, not only static files.
