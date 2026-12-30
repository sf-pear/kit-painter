# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- `format` is now 9. It goes up when what is stored changes, and an app opens only kits of its own format: nothing is converted, and one kept in the browser is taken away. The sample kit is then made again.

## The kit file (`.kit.json`)

`{ kit, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each drawing as a PNG, grey unless its layer has `keep`, by `<option id>:<layer id>`.

## The kit (`doc`)

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `palettes` | what a layer's grey means and the colours it can have: `{ id, name?, from?, colours?, follows?, each?, usual?, steps, base, places, tune?, opacity, multiply?, blend? }`. `colours`: its own, each `{ id, name, colour }`. `follows`: the id of the palette whose colours it takes, with its own shades; a character has the same choice there until it has one of its own for this palette (eyebrows after the hair, lips after the skin). Neither: it has one look. `each`: every layer in it has a choice of its own (a coat and a hat); absent: one choice for the whole character. `usual`: most characters have its first colour. The sums are in `src/paint/ramp.ts` |
| `palettes[].steps` | the points of the ramp, dark to light: `{ at, name? }` with a shift of the picked colour (`light`, `white`, `chroma`, `hue`, `limit`) or a `fixed` colour. `at`: 0 (black) to 1 (white). A `name` is marked on the ramp; `line`, `shine` and `catchlight` are the app's own words |
| `palettes[].places` | where the named places are, 0 to 1: `occlusion`, `core`, `halftone`, `highlight`; the fifth, Base, is `base`. One that means nothing on the material is absent. |
| `palettes[].tune` | what was changed on top of the steps: `{ all?, colours? }`. `all` is for every colour; `colours` is by colour id, and is added to `all` for that colour. Each has changes by place (`base` too): `{ value, saturation, temperature }`, -1 to 1. Absent: nothing was changed, and the ramp is just its steps |
| `parts` | slots: `{ id, name, layers, options, canBeEmpty?, many?, group?, fades? }`. `group`: the name of the folder it is listed in; without one it is listed outside the folders |
| `blends` | `{ id, name, blend, opacity }[]`: the named blends a layer that keeps its colours can sit with, tuned once for every layer that uses one. `blend`: `normal`, `multiply`, `overlay`, `soft-light`, `skin-ink` or `skin-makeup` (the sums are in `src/paint/blend.ts`). `opacity`: 0 to 1. A kit starts with one, Tattoo |
| `folders` | the folders slots are listed in, in that order: `{ name, keep? }`. `keep`: its slots stay showing while drawing with something else shown alone. One can be empty. A folder a slot names that is not here is added |
| `parts[].layers` | `{ id, name, palette, keep?, blendId?, mask?, clip?, snap?, warpsWithBuild?, makeupMask?, clipToHead? }`. `keep`: true where its pictures keep their own colours; they are then stored in colour, and the palette and `levels` are not used. `blendId`, with `keep`: the id of one of the kit's `blends`, how it sits on what is under it (absent: it covers it). `list`: the colour list it uses, for a layer whose material takes "a colour list" (absent: the usual one for its material). `mask`: it is an opening. `clip`: the id of the opening that cuts it. `snap`: the id of the opening it follows (eyelashes): what was drawn along the top edge of one eye shape's opening is moved to the top edge of the one worn, see `src/paint/snap.ts`. `warpsWithBuild`: follows the character's `build` neck/shoulder warp. `makeupMask`: soft-painted makeup coverage mask. `clipToHead`: clipped to the active Face/Head silhouette |
| `buildBand` | optional `{ start, end }` (normalized 0–1 from top) where the Build warp ramps from 0 to full |
| `parts[].options` | `{ id, name, drawnOn? }`. `drawnOn`, for a layer with `snap`: the id of the option (the eye shape) it was drawn on, where it shows exactly as painted (absent: the first option of the opening's slot) |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `cast` | the test characters: `people` (each a `character`, and `kept`), and `on`, which of them is on the canvas; for that one `character` above counts. Only for the app, a game ignores it |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `guide` | where the person was, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `colours?` (the id of a colour, by what the choice is for: a palette's id, or a layer's where its palette says `each`; absent: what the palette follows, or its first colour), `fades?` (strength by slot, 0 to 1), `build?` (clamped `-12` to `+18`, absent: `0`). An id that is no longer there shows the first colour.

## In the browser

A kit is kept under `doc:<id>`, its drawings under `picture:<id>:<option id>:<layer id>`.

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, now 6 (6: a material's `source` is `none`, `own` (each layer has its choice) or the material's own id, with `follows` where it takes another's colours, and a preset's `colours` has every choice by that id or by layer, in place of `skin`, `hair`, `eyes`, `brows` and `beard`; 2: a layer's `source` can be `keep`, which has no material; 3: a layer in the stack says `blend` in place of `multiply`; 4: adds `skin-ink`/`skin-makeup` blends, `warpsWithBuild`, `build`, `buildBand`, and `snap`, with `drawnOn` on the options that follow an opening; 5: a slot no longer says `base`, only its `group`), and says `slots`, `options` and `presets`. What each field is for is in the README beside it. It has the colour lists that are used, and characters and ramps go by colour id.
