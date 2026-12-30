# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- `format` is now 7. It goes up when what is stored changes, and an app opens only kits of its own format: nothing is converted. The starter kit is then made again.

## The kit file (`.kit.json`)

`{ kit, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each drawing as a PNG, grey unless its layer has `keep`, by `<option id>:<layer id>`.

## The kit (`doc`)

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `tones` | skin tones: `{ id, name, colour }` |
| `lists` | the other colour lists: `{ id, name, colours }`, each colour `{ id, name, colour }` as a skin tone is. Every kit has `hair`, `eyes`, `eyeball`, `pupil`, `clothes` and `accessories`; a kit with a Makeup slot has `makeup`; a layer's own list has an id of its own. A list always has a colour |
| `materials` | how grey becomes colour: `{ id, name?, from?, source, steps, base, places, tune?, opacity, multiply?, blend? }`. The sums are in `src/paint/ramp.ts` |
| `materials[].steps` | the points of the ramp, dark to light: `{ at, name? }` with a shift of the picked colour (`light`, `white`, `chroma`, `hue`, `limit`) or a `fixed` colour. `at`: 0 (black) to 1 (white). A `name` is marked on the ramp; `line`, `shine` and `catchlight` are the app's own words |
| `materials[].places` | where the named places are, 0 to 1: `occlusion`, `core`, `halftone`, `highlight`; the fifth, Base, is `base`. One that means nothing on the material is absent. No `places` at all: those of the material it was made from |
| `materials[].tune` | what was changed on top of the steps: `{ all?, colours? }`. `all` is for every colour; `colours` is by colour id, and is added to `all` for that colour. Each has changes by place (`base` too): `{ value, saturation, temperature }`, -1 to 1. Absent: nothing was changed, and the ramp is just its steps |
| `parts` | slots: `{ id, name, layers, options, canBeEmpty?, many?, group?, fades? }`. `group`: the name of the folder it is listed in; without one it is listed outside the folders |
| `blends` | `{ id, name, blend, opacity }[]`: the named blends a layer that keeps its colours can sit with, tuned once for every layer that uses one. `blend`: `normal`, `multiply`, `overlay`, `soft-light`, `skin-ink` or `skin-makeup` (the sums are in `src/paint/blend.ts`). `opacity`: 0 to 1. A kit starts with one, Tattoo |
| `folders` | the folders slots are listed in, in that order: `{ name, keep? }`. `keep`: its slots stay showing while drawing with something else shown alone. One can be empty. A folder a slot names that is not here is added |
| `parts[].layers` | `{ id, name, material, list?, keep?, blendId?, mask?, clip?, snap?, warpsWithBuild?, makeupMask?, clipToHead? }`. `keep`: true where its pictures keep their own colours; they are then stored in colour, and the material and `levels` are not used. `blendId`, with `keep`: the id of one of the kit's `blends`, how it sits on what is under it (absent: it covers it). `list`: the colour list it uses, for a layer whose material takes "a colour list" (absent: the usual one for its material). `mask`: it is an opening. `clip`: the id of the opening that cuts it. `snap`: the id of the opening it follows (eyelashes): what was drawn along the top edge of one eye shape's opening is moved to the top edge of the one worn, see `src/paint/snap.ts`. `warpsWithBuild`: follows the character's `build` neck/shoulder warp. `makeupMask`: soft-painted makeup coverage mask. `clipToHead`: clipped to the active Face/Head silhouette |
| `buildBand` | optional `{ start, end }` (normalized 0–1 from top) where the Build warp ramps from 0 to full |
| `parts[].options` | `{ id, name, drawnOn? }`. `drawnOn`, for a layer with `snap`: the id of the option (the eye shape) it was drawn on, where it shows exactly as painted (absent: the first option of the opening's slot) |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `cast` | the test characters: `people` (each a `character`, and `kept`), and `on`, which of them is on the canvas; for that one `character` above counts. Only for the app, a game ignores it |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `guide` | where the person was, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `toneId`, `hair`, `eyes`, `brows?`, `beard?` (absent: as the hair), `colours?` (by layer, absent: the list's first colour), `fades?` (strength by slot, 0 to 1), `build?` (clamped `-12` to `+18`, absent: `0`). Every colour is the id of one in its list: `toneId` in `tones`, `hair`, `brows` and `beard` in the hair list, `eyes` in the eyes list. An id that is no longer there shows the list's first colour.

## In the browser

A kit is kept under `doc:<id>`, its drawings under `picture:<id>:<option id>:<layer id>`.

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, now 5 (2: a layer's `source` can be `keep`, which has no material; 3: a layer in the stack says `blend` in place of `multiply`; 4: adds `skin-ink`/`skin-makeup` blends, `warpsWithBuild`, `build`, `buildBand`, and `snap`, with `drawnOn` on the options that follow an opening; 5: a slot no longer says `base`, only its `group`), and says `slots`, `options` and `presets`. What each field is for is in the README beside it. It has the colour lists that are used, and characters and ramps go by colour id.
