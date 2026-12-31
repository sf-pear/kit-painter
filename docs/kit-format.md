# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- The format is 1 and stays 1 while the app has no users. When what a kit stores changes, the sample is made again.

## The kit file (`.kit.json`)

`{ kit, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each drawing as a PNG, grey unless its layer has `keep`, by `<option id>:<layer id>`.

## The kit (`doc`)

`parts` holds features. Within each feature, components holds the artist's parts, each with a stable ID and name. A layer's partId references its component. Filter by only before grouping the layers for an option. The global stack is the sole paint order.

A feature references its palette directly. An empty layer palette inherits the feature palette, or displays grey when unassigned. Character colours are selected independently by feature ID (prefixed with `feature/` when an ID collides with a palette). Each character can store `links`, an array of groups of selection IDs sharing a palette. A linked edit updates each member so unlinking preserves the current colour. Explicit layer palettes, masks and original RGB artwork retain their own behaviour. A palette may have a single fixed colour.

Each named colour owns ramp with shades and base. The palette's own stops seed new colours and serve as the ramp for a material without named colours. The selected colour's stops and base determine the LUT. Tuning is keyed by shade and colour ID.

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `palettes` | what a layer's grey means and the colours it can have: `{ id, name?, from?, colours?, each?, usual?, shades, base, tune?, opacity, blend? }`. `colours`: its own, each `{ id, name, colour }`. Absent: it has one look. `each`: every layer in it has a choice of its own (a coat and a hat); absent: one choice for the whole character. `usual`: most characters have its first colour. The sums are in `src/paint/ramp.ts` |
| `palettes[].shades` | its shades, dark to light, 2 to 9 of them: `{ id, name?, at }` with a shift of the picked colour (`light`, `white`, `chroma`, `hue`, `limit`) or a `fixed` colour. `at`: the grey it is painted with, 0 (black) to 1 (white). Colours between two shades are mixed; before the first and after the last the colour stays. Without a `name`, the app has the word for these ids: `occlusion`, `line`, `core`, `shadow`, `halftone`, `base`, `light`, `highlight`, `shine`, `catchlight`, `black`, `white` |
| `palettes[].base` | the id of the shade that is the picked colour itself: the grey painting starts on |
| `palettes[].blend` | how it is mixed with what is under it, `multiply`, `overlay` or `soft-light`; absent: normal (the sums are in `src/paint/blend.ts`). How solid it is, is `opacity`, 0 to 1: blush and eye makeup start at 0.5, ink at 0.8 |
| `palettes[].tune` | what was changed on top of the shades: `{ all?, colours? }`. `all` is for every colour; `colours` is by colour id, and is added to `all` for that colour. Each has changes by shade id: `{ value, saturation, temperature }`, -1 to 1. `value` is how far the shade is moved along the strip (black, the shades in order each the same way from the next, white): 1 is all the way to white, -1 to black, and it takes the colour the strip has there; a shade stops short of the ones beside it. `saturation` and `temperature` are laid over that colour. Absent: nothing was changed |
| `parts` | features: `{ id, name, components?, palette?, layers, options, canBeEmpty?, many?, group?, fades?, keep? }`. `keep` ("Pin" on screen): it stays showing while something else is shown alone, as a folder's `keep`. `group`: the name of the folder it is listed in; without one it is listed outside the folders |
| `folders` | the folders slots are listed in, in that order: `{ name, keep? }`. `keep`: its slots stay showing while drawing with something else shown alone. One can be empty. A folder a slot names that is not here is added |
| `buildOrder` | the folders' names in the order Build lists them: the order things are chosen in (Base, Face, Eyes, Hair). Absent, or for a folder not named: the ones kept showing first, then the rest as in `folders` |
| `parts[].layers` | `{ id, name, partId?, palette, only?, optional?, keep?, blend?, opacity?, mask?, clip?, exclude?, snap?, warpsWithBuild?, makeupMask?, fades? }`. `fades`: turned on and off, and as strong as wanted, apart from the rest of its feature (lipstick on lips); how strong is in the character's `fades` by the layer's id, absent: off. `only`: the ids of the options that have this layer (a coat's buttons); absent: every option has it, a new one too, and an option's pictures are only kept for the layers it has. `optional`: a switch, the player can turn the layer off (untidy hairs on an eyebrow); every option has it. `keep`: true where its pictures keep their own colours; they are then stored in colour, and the palette and `levels` are not used. `blend` and `opacity`, with `keep`: how it is mixed with what is under it, as a palette's (absent: it covers it). `list`: the colour list it uses, for a layer whose material takes "a colour list" (absent: the usual one for its material). `mask`: it is a mask, never shown itself; any feature can have some. `clip` ("Intersect" on screen): the id of the layer it shows only inside, `exclude` ("Subtract"): of the one it is hidden inside; each a mask or any painted layer, in the option worn, or in its own feature in the same option. `snap` ("Follow"): the id of the mask it follows (eyelashes): what was drawn along the top edge of one eye shape's opening is moved to the top edge of the one worn, see `src/paint/snap.ts`. `warpsWithBuild`: follows the character's `build` neck/shoulder warp. `makeupMask`: soft-painted makeup coverage mask. |
| `buildBand` | optional `{ start, end }` (normalized 0–1 from top) where the Build warp ramps from 0 to full |
| `parts[].options` | `{ id, name, about?, drawnOn? }`. `about`: what it should be, in words, drawn or not. `drawnOn`, for a layer with `snap`: the id of the option (the eye shape) it was drawn on, where it shows exactly as painted (absent: the first option of the opening's slot) |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `cast` | the test characters: `people` (each a `character`, and `kept`), and `on`, which of them is on the canvas; for that one `character` above counts. Only for the app, a game ignores it |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `guide` | the feature, option (optionId) and layer being edited, independent of equipment, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `colours?` (the id of a colour, by what the choice is for: a palette ID for a shared choice, feature ID for an independent choice, or layer ID where its palette says `each`; absent: its first colour), `fades?` (strength by slot, 0 to 1), `off?` (the switches turned off, by layer id), `build?` (clamped `-12` to `+18`, absent: `0`). An id that is no longer there shows the first colour.

## In the browser

A kit is kept under `doc:<id>`, its drawings under `picture:<id>:<option id>:<layer id>`. Brushes opened from files are under `brushes`, for every kit: `{ id, name, brushes }` for each set, each brush `{ id, name, text, size, mouse, wide }`, with `text` a `.myb` and `wide` how wide it was measured to paint. A brush that stamps pictures has its settings as `text` (`StampBrush`), and `stamp`, a number for its pictures, which are under `brush:<id>` as `{ tips, paper }`. They are never in a kit or its file.

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, 1, and says `slots`, `options` and `presets`. What each field is for is in the README beside it. It has the colour lists that are used, and characters and ramps go by colour id.
