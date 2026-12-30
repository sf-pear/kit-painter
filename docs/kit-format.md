# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- New fields that mean nothing when absent (`buildOrder`, `player`, `optional`, `off`, `only`, a slot's `keep` and `with`) were added without raising `format`: every kit of format 10 still reads the same.
- `format` is now 10 (10: a palette's shades are one list, each with an id; 9: palettes). It goes up when what is stored changes, and an app opens only kits of its own format: nothing is converted, and one kept in the browser is taken away. The sample kit is then made again.

## The kit file (`.kit.json`)

`{ kit, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each drawing as a PNG, grey unless its layer has `keep`, by `<option id>:<layer id>`.

## The kit (`doc`)

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `palettes` | what a layer's grey means and the colours it can have: `{ id, name?, from?, colours?, follows?, each?, usual?, shades, base, tune?, opacity, blend? }`. `colours`: its own, each `{ id, name, colour }`. `follows`: the id of the palette whose colours it takes, with its own shades; a character has the same choice there until it has one of its own for this palette (eyebrows after the hair, lips after the skin). Neither: it has one look. `each`: every layer in it has a choice of its own (a coat and a hat); absent: one choice for the whole character. `usual`: most characters have its first colour. `player`: false where the player doesn't pick its colour and the game always shows the same; absent: the player picks. The sums are in `src/paint/ramp.ts` |
| `palettes[].shades` | its shades, dark to light, 2 to 9 of them: `{ id, name?, at }` with a shift of the picked colour (`light`, `white`, `chroma`, `hue`, `limit`) or a `fixed` colour. `at`: the grey it is painted with, 0 (black) to 1 (white). Colours between two shades are mixed; before the first and after the last the colour stays. Without a `name`, the app has the word for these ids: `occlusion`, `line`, `core`, `shadow`, `halftone`, `base`, `light`, `highlight`, `shine`, `catchlight`, `black`, `white` |
| `palettes[].base` | the id of the shade that is the picked colour itself: the grey painting starts on |
| `palettes[].blend` | how it is mixed with what is under it, as in `blends`; absent: normal. Ink has `multiply` |
| `palettes[].tune` | what was changed on top of the shades: `{ all?, colours? }`. `all` is for every colour; `colours` is by colour id, and is added to `all` for that colour. Each has changes by shade id: `{ value, saturation, temperature }`, -1 to 1. `value` is how far the shade is moved along the strip (black, the shades in order each the same way from the next, white): 1 is all the way to white, -1 to black, and it takes the colour the strip has there; a shade stops short of the ones beside it. `saturation` and `temperature` are laid over that colour. Absent: nothing was changed |
| `parts` | slots: `{ id, name, layers, options, canBeEmpty?, many?, group?, fades?, player?, keep?, with? }`. `player`: false where the player doesn't pick which option; absent: the player picks. `keep`: it stays showing while something else is shown alone, as a folder's `keep`. `with`: the ids of the slots shown with it when only it shows. `group`: the name of the folder it is listed in; without one it is listed outside the folders |
| `blends` | `{ id, name, blend, opacity }[]`: the named blends a layer that keeps its colours can sit with, tuned once for every layer that uses one. `blend`: `normal`, `multiply`, `overlay`, `soft-light`, `skin-ink` or `skin-makeup` (the sums are in `src/paint/blend.ts`). `opacity`: 0 to 1. A kit starts with one, Tattoo |
| `folders` | the folders slots are listed in, in that order: `{ name, keep? }`. `keep`: its slots stay showing while drawing with something else shown alone. One can be empty. A folder a slot names that is not here is added |
| `buildOrder` | the folders' names in the order Build lists them: the order things are chosen in (Base, Face, Eyes, Hair). Absent, or for a folder not named: the ones kept showing first, then the rest as in `folders` |
| `parts[].layers` | `{ id, name, palette, only?, optional?, keep?, blendId?, mask?, clip?, snap?, warpsWithBuild?, makeupMask?, clipToHead? }`. `only`: the ids of the options that have this layer (a coat's buttons); absent: every option has it, and an option's pictures are only kept for the layers it has. `optional`: a switch, the player can turn the layer off (untidy hairs on an eyebrow); every option has it. `keep`: true where its pictures keep their own colours; they are then stored in colour, and the palette and `levels` are not used. `blendId`, with `keep`: the id of one of the kit's `blends`, how it sits on what is under it (absent: it covers it). `list`: the colour list it uses, for a layer whose material takes "a colour list" (absent: the usual one for its material). `mask`: it is an opening. `clip`: the id of the opening that cuts it. `snap`: the id of the opening it follows (eyelashes): what was drawn along the top edge of one eye shape's opening is moved to the top edge of the one worn, see `src/paint/snap.ts`. `warpsWithBuild`: follows the character's `build` neck/shoulder warp. `makeupMask`: soft-painted makeup coverage mask. `clipToHead`: clipped to the active Face/Head silhouette |
| `buildBand` | optional `{ start, end }` (normalized 0–1 from top) where the Build warp ramps from 0 to full |
| `parts[].options` | `{ id, name, drawnOn? }`. `drawnOn`, for a layer with `snap`: the id of the option (the eye shape) it was drawn on, where it shows exactly as painted (absent: the first option of the opening's slot) |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `cast` | the test characters: `people` (each a `character`, and `kept`), and `on`, which of them is on the canvas; for that one `character` above counts. Only for the app, a game ignores it |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `guide` | where the person was, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `colours?` (the id of a colour, by what the choice is for: a palette's id, or a layer's where its palette says `each`; absent: what the palette follows, or its first colour), `fades?` (strength by slot, 0 to 1), `off?` (the switches turned off, by layer id), `build?` (clamped `-12` to `+18`, absent: `0`). An id that is no longer there shows the first colour.

## In the browser

A kit is kept under `doc:<id>`, its drawings under `picture:<id>:<option id>:<layer id>`.

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, now 7 (7: `player` on a slot and a material, `optional` and `only` on a layer, `off` in a preset; 6: a material's `source` is `none`, `own` (each layer has its choice) or the material's own id, with `follows` where it takes another's colours, and a preset's `colours` has every choice by that id or by layer, in place of `skin`, `hair`, `eyes`, `brows` and `beard`; 2: a layer's `source` can be `keep`, which has no material; 3: a layer in the stack says `blend` in place of `multiply`; 4: adds `skin-ink`/`skin-makeup` blends, `warpsWithBuild`, `build`, `buildBand`, and `snap`, with `drawnOn` on the options that follow an opening; 5: a slot no longer says `base`, only its `group`), and says `slots`, `options` and `presets`. What each field is for is in the README beside it. It has the colour lists that are used, and characters and ramps go by colour id.
