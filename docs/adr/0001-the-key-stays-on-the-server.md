# 0001: The CoinGecko key stays on the server

Date: 2026-12-01. Status: accepted.

## Context

The track allows a static site that calls the API with caching. But the Analyst plan key is a paid, rate-limited secret,
the Wallet Pack needs calls per address at request time (balances, PnL, trades). A pure static site would have to ship
the key to the browser.

## Decision

A small Node server (`server/`) owns every CoinGecko call, and every other keyed provider (Helius, Tokens.xyz), and
caches responses. The web app (`web/`) only talks to `/api`. Pure rules (era detection, personas, fossils) live in
`shared/` so the server computes `/api/world` and the browser reads the same rules and types.

## Consequences

- No key reaches the browser, and a key can be rotated without rebuilding the web app.
- One cache serves every visitor, which keeps the Analyst plan's rate limit safe during judging.
- Hosting needs a server, not only static files.
