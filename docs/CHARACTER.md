# Origins character bible

Written 1 Dec 2026 from the master SVGs. This is the only spec for the gecko and for every creature, plant and prop in
the world. If a drawing breaks a rule here, fix the drawing, not the rule. The visual look is flat saturated vector shapes
with no outlines and top-down lighting; the early storyboard reference is `docs/storyboards/walk-v2.html`.

**In one line:** a lime-green gecko with three darker spots, a curled tail and one big round eye, drawn in flat fills
with no outline and lit from above.

---

## 1. Sources of truth (one copy each)

| What | Where |
| --- | --- |
| The gecko: master and poses | `web/src/art/gecko/`: `walk.svg` (the master), `hatch.svg`, `cheer.svg`, `startled.svg`, `mark.svg` |
| Persona creatures | `web/src/art/creatures/`: `ancient-one`, `survivor`, `fossil-collector`, `hatchling-hunter`, `fire-starter`, `grazer`, `shellback`, `mayfly` |
| Era creatures | `web/src/art/creatures/`: `jellyfish`, `trilobite`, `shrew` (and `grazer`, scaled up, as the Jurassic giants) |
| Flora and foreground | `web/src/art/flora/`: `lava-rocks`, `reef`, `fern`, `cycad`, `conifer`, `grass`, `first-cities`, `ice` |
| Fossils and props | `web/src/art/props/`: `egg`, `flag`, `bone`, `ammonite` |
| Review sheet | `docs/storyboards/art-kit.html`, rebuilt with `tools/art/make-sheet.py`; published as the "Gecko Art Kit" artifact |
| Index of every design file | `docs/brand/README.md` |

Refer to these files by path. Don't copy them into other folders.

## 2. File rules (every asset)

1. **One asset per file**, a plain SVG with a `viewBox` and a `<title>`. No `width`/`height`, no scripts, no filters,
   no images. The only gradient allowed is the Solana gradient on the flag (id `gg-solg`).
2. **Origin is where it touches the ground**: (0, 0) is the middle of its feet or base. Swimmers and fliers
   (`ancient-one`, `mayfly`, `jellyfish`) and loose fossils (`bone`, `ammonite`) have their origin at the body centre.
3. **Facing right.** The renderer mirrors with `scale(-1,1)` when needed.
4. **Units are the gecko's.** 1 unit = 1 px when the gecko is drawn at scale 1. Keep creatures to their true size
   against the gecko (see the line-up on the sheet); the renderer scales creatures by market cap or position, never
   the file.
5. **Flat fills, no outlines.** Strokes only for limbs, tails, antennae, ribs and highlight lines, always with round caps.
6. **The renderer adds light, not the file**: cast shadows, glows, haze, bloom and grain are drawn by the scene. Files
   never contain them.
7. **A neck is part of the body.** A neck that grows out of the body is drawn in the same path, so the chest flows into
   it, and every shade and highlight stays inside that outline. A separate shape tucked behind the body leaves a step.

## 3. Shading (every form)

Light comes from above. Each form gets three tones, as flat shapes:

| Tone | How to pick it | Where it goes |
| --- | --- | --- |
| Base | The saturated body colour | The whole silhouette |
| Shade | Base pushed darker and slightly cooler (toward blue or purple), never toward grey or black | The belly, the jaw, the far side, far legs |
| Light | Base pushed lighter and slightly warmer (toward yellow) | A thin line or sliver along the top edge |

Darkest colour anywhere is ink `#15122a`. No pure black, no pure grey.

## 4. The gecko

### Construction (measured on `walk.svg`)

| Measure | Value |
| --- | --- |
| Length | 192 units, tail curl (x −112) to snout (x 80) |
| Height | 52 units standing, feet at y 0 to the top of the head at y −52 |
| Body | an egg shape from x −42 to 48, belly line at y −8 |
| Head | from x 34 to 79, top at y −52, jaw at y −22; overlaps the body's front |
| Eye | centre (60, −38), radius 8.5; pupil radius 5 shifted 2 toward the snout; catchlight radius 2 up and back |
| Spots | three, along the back at x −22, −4 and 15 |
| Legs | four, curved strokes 8 wide (near) and 7 wide (far, in the deep green); three round toe pads each, radius 4 |
| Tail | a tapered curl that ends in a loop at the left, its own slightly darker green, with a light line along the top |

### Colours (locked)

| Name | Hex | Use |
| --- | --- | --- |
| Base | `#7cc63a` | Body, head, near legs |
| Shade | `#4f9a26` | Belly, jaw, eyelid line |
| Deep | `#3d7a1f` | Far legs and toes |
| Light | `#c4f07a` | Back and head highlight lines |
| Spot | `#5aa82c` | The three back spots |
| Tail | `#62b030` | Tail |
| Tail light | `#9ade55` | Tail highlight |
| Blush | `#ff9a8a` at 55% | Cheek |
| Mouth | `#2f6a16` | Mouth line |
| Ink | `#15122a` | Pupil |

### Eyes and mouth

| Expression | Eye | Mouth | Used in |
| --- | --- | --- | --- |
| Normal | Round eye as above, shade eyelid line above it | Short line up toward the snout | Walk, hatch, fossil collector |
| Happy | A closed arch in ink, no white | Wide smile | Cheer |
| Wide | Bigger white (10.5), small pupil (3.2), eyelid raised | Small "o" | Startled |

### Poses

| Pose | File | Where it's used |
| --- | --- | --- |
| Walk | `walk.svg` | The gecko on the ridge under the Wrapped pack; rotated to follow the ground's slope (±22° at most) |
| Hatch | `hatch.svg` | The hatch set piece on the ridge |
| Cheer | `cheer.svg` | The summit set piece and every hop; the Solana Pack's card creature. The flag is its own prop, planted beside the gecko |
| Startled | `startled.svg` | The crash set piece (the meteor) |
| Mark | `mark.svg` | Top bar, favicon, collector card corner |

New poses reuse the master's parts (copy the paths from `walk.svg` and transform them) so the gecko never drifts off model.

## 5. The cast

Every creature shares the gecko's eye: a white circle, an ink pupil shifted toward the front, one white catchlight up
and back. Faces stay friendly: the personas are badges of honour, never roasts.

| File | Who | Size against the gecko | Palette |
| --- | --- | --- | --- |
| `ancient-one.svg` | Coelacanth, the Ancient One | About as long | Deep blue `#3d5fb0` with pale spots |
| `survivor.svg` | Cockroach, the Survivor | A little shorter, antennae up | Glossy brown `#8a4a2a` with a sheen line |
| `fossil-collector.svg` | The gecko in a pith helmet with a bone in its mouth | Same | Gecko + sand `#ead6a4` |
| `hatchling-hunter.svg` | Egg-thief raptor holding an egg | Taller, on two legs | Orange `#ff8a3a`, teal crest |
| `fire-starter.svg` | Fire-breather with back spikes and horns | Same length, plus its flame | Magenta `#e0497a`, gold belly |
| `grazer.svg` | Herd sauropod; the Jurassic giants at 3–5× | Much bigger | Teal `#5fb3a0` |
| `shellback.svg` | Tortoise with a plated dome | Shorter, taller | Olive skin, golden shell |
| `mayfly.svg` | Mayfly with clear wings and three tails | Small | Gold `#ffc145`, pale wings |
| `jellyfish.svg` | Cambrian tokens | Small to large by market cap | Pink `#ff7ad0` |
| `trilobite.svg` | Cambrian floor dweller | Small | Warm brown `#b07a4a` |
| `shrew.svg` | Paleocene survivors; your tokens alive today | Small | Fawn `#c88a5a` |

## 6. Flora and foreground

Each era has at least one. Foreground pieces are drawn large and cropped into a frame's bottom corners, one cluster
per side, mirrored on the right.

| Era | Pieces |
| --- | --- |
| Hadean, Asteroid | `lava-rocks` (glowing cracks are the only "light" a file may carry) |
| First life, Cambrian | `reef` |
| Devonian | `fern` |
| Jurassic | `cycad`, `conifer` |
| Paleocene | `fern`, `conifer` |
| Stone Age | `grass` |
| Holocene | `grass`, `conifer` |
| First Cities | `first-cities` (the spot SOL ETF hall and the Firedancer tower) |
| Ice Age, Today | `ice` |

## 7. Don't

- Don't outline anything, and don't add gradients inside a creature.
- Don't draw a cast shadow, glow or haze into a file.
- Don't change the gecko's colours, eye or spot count, or give it clothes except a persona's prop.
- Don't add creatures, logos or mascots of real projects. Tokens are drawn as animals, never as their logos.
- Don't redraw an asset in a scene; place the file.

## 8. Prompt block (for any image tool)

Attach `walk.svg` rendered at 1024 px and paste:

> A cute lime-green gecko (#7cc63a) seen from the side, facing right: egg-shaped body, three darker green spots on the
> back, a tail that curls into a loop, one big round white eye with a dark pupil and a white catchlight, pink cheek.
> Flat vector shapes with no outlines, lit from above: a darker belly and a thin light line along the back. Saturated
> editorial vector style, bold colours, no text.
