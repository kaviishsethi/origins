# Origins

Solana's year and your wallet's, as collector packs and short films, in a world built from CoinGecko data. These are the
words the product and the code share.

## The world

**World**:
The one scene every pack, film and embed is set in: the ground, plants, weather, creatures and fossils, all drawn from
data.

**Ground**:
SOL's daily price on a log scale, drawn as terrain. The same ground everywhere.
_Avoid_: chart, line, terrain (fine in prose)

**Era**:
A stretch of time whose regime a rule detected in the data, named after an Earth era (Cambrian, Asteroid, Ice age…).
_Avoid_: phase, period

**Era rule**:
One tunable test over the data that marks an era (e.g. a drawdown of 70% or more within 60 days is an Asteroid).

**Creature**:
A token drawn as an animal, sized by market cap (Solana) or by position (your wallet).
_Avoid_: coin icon, token sprite

**Fossil**:
A dead token: liquidity under $1k, a zero price, or 24h volume under $1k while 95% or more below its high. Missing data
is never a fossil.
_Avoid_: rug, dead coin (fine in copy)

**Field notes**:
The stats for one era: return, maximum drawdown, days, best and worst week, share of its tokens still alive.

**Survival study**:
Of a DEX's newest pools, how many are still trading on Day 1, 7 and 30, and alive Today ($10k+ liquidity and $1k+
24h volume). Run per DEX, it is the **Extinction Lab**.

## The product

**Home**:
`/`, the parallax hub with a door to Wrapped and one to Stories.

**Pack**:
The 2026 Wrapped at `/wrapped`: a sealed foil booster you rip open, then reveal card by card. The **Solana Pack** covers
the last 12 months of the market; the **Wallet Pack** is built for one address and adapts to what it did.
_Avoid_: story mode, journey, deck (fine in code)

**Card**:
One moment in a pack, with a rarity (common, uncommon, rare, holo). The last is the **Holo**, which arrives face-down
and flips into the share rail. The **binder** lays every card out at the end.
_Avoid_: slide, stop

**Collector Studio**:
The one place a pack leaves the app: PNG, film, caption or X post, with privacy applied to all of them.

**Episode**:
One short film in Solana Stories at `/stories/<slug>`. The seven of the season are listed in `web/src/short/episodes.ts`.
_Avoid_: short (the old name, kept in code paths)

## Your wallet

**Hatch**:
Where a wallet starts: its earliest successful transaction, including activity in its token accounts. When only a
partial history is available, the earliest observed date is called **First seen**. Solana's own hatch is Genesis
(16 Mar 2020).

**Persona**:
The wallet's species, picked by rules over its trades and balances (Ancient One, Survivor, Fossil Collector, Hatchling
Hunter, Fire Starter, Grazer, Shellback, Mayfly). The strongest is the reveal; the next two are trait chips.
_Avoid_: archetype, label, roast

**Habitat**:
A wallet's mix of token categories ("memecoin plains"). In the Extinction Lab, each DEX is a habitat.

**Graveyard**:
The tokens a wallet held that are now fossils.
