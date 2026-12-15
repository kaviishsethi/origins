# Origins design files

Everything that sets how Origins looks, in one list. Refer to files by path; don't copy them into other folders.

| What | Where | Notes |
| --- | --- | --- |
| Character bible | [../CHARACTER.md](../CHARACTER.md) | The only spec for the gecko and every creature, plant and prop. Read it before drawing anything. |
| Master art | [../../web/src/art/](../../web/src/art/) | 28 SVGs: `gecko/`, `creatures/`, `flora/`, `props/`. The source of truth; edit these directly. |
| Brand mark | [../../web/src/art/gecko/mark.svg](../../web/src/art/gecko/mark.svg) | The gecko's head, for the top bar, favicon and collector card corner. |
| X profile | [x-logo.png](x-logo.png), [x-banner.png](x-banner.png) | Avatar (800×800) and header (1500×500) for https://x.com/originsdata. |
| Art kit sheet | [../storyboards/art-kit.html](../storyboards/art-kit.html) | Every asset on its era's colours, and the cast to scale. Published: https://claude.ai/artifact/94hP3cuLGdSMG68o2cfjGp |
| Storyboard v2: the wallet's walk | [../storyboards/walk-v2.html](../storyboards/walk-v2.html) | The source of the world's era colours and atmosphere (`web/src/world/palettes.ts`, `atmosphere.ts`); the walk itself was replaced by the Wrapped packs. 12 desktop frames, 4 phone frames, the whole world as a panorama. Published: https://claude.ai/artifact/LsySTxMjsZ8brid2DN9BMF |
| Storyboard v1: the card deck | [../storyboards/wallet-life-v1.html](../storyboards/wallet-life-v1.html) | Superseded on 1 Dec 2026 (the wallet's life is now a walk, not cards). Kept for reference. |
| Solana's life storyboard ("Gecko Through Time") | https://claude.ai/artifact/1KfGBvdTM3Jzg4KbQSjfT5 | Not in the repo: the link couldn't be opened from here. Save it into `../storyboards/` if you want a copy. |
| Plan, decisions, ideas | [Origins HQ](https://app.notion.com/p/429edb4e40de8187a028ed49231ec76b) | Notion. The Decisions database wins over the repo when they differ. |

## Tools

```bash
python3 -I tools/art/make-sheet.py web/src/art docs/storyboards/art-kit.html   # rebuild the art kit sheet after editing an SVG
python3 -I tools/art/make-art.py web/src/art                                  # how the first masters were drawn; keeps existing files (--force overwrites)
```

## Local only

`docs/references/` holds what the art was studied from: frames from Kurzgesagt's "4.5 Billion Years in 1 Hour" intro,
Harmony's Period Recap screens (from Appllama, the pattern for the phone frames) and the SOL price snapshot the
storyboard's real ground came from. It is not tracked: the repo goes public, and those frames and screenshots aren't
ours to republish.
