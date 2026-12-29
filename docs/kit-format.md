# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- `format` goes up when an older app would lose or misread something. An app refuses a kit with a higher number than its own.

## The kit file (`.kit.json`)

`{ kit, size, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each drawing as a PNG, grey unless its layer has `keep`, by `<option id>:<layer id>`. `size` is from before canvases had two sides; only `doc` says the size.

## The kit (`doc`)

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `tones` | skin tones: `{ id, name, colour }` |
| `lists` | the other colour lists: `{ id, name, colours }`, each colour `{ id, name, colour }` as a skin tone is. Every kit has `hair`, `eyes`, `eyeball`, `pupil`, `clothes` and `accessories`; a kit with a Makeup slot has `makeup`; a layer's own list has an id of its own. A list always has a colour |
| `materials` | how grey becomes colour, see `src/paint/ramp.ts` |
| `parts` | slots: `{ id, name, layers, options, canBeEmpty?, many?, group?, fades? }` |
| `parts[].layers` | `{ id, name, material, list?, keep?, blend?, opacity?, mask?, clip? }`. `keep`: true where its pictures keep their own colours; they are then stored in colour, and the material and `levels` are not used. `blend`, with `keep`: `multiply`, `overlay` or `soft-light`, how it is mixed with what is under it (absent: it covers it; the sums are in `src/paint/blend.ts`). `opacity`, with `keep`: 0 to 1 (absent: 1). `list`: the colour list it uses, for a layer whose material takes "a colour list" (absent: the usual one for its material). `mask`: it is an opening. `clip`: the id of the opening that cuts it |
| `parts[].options` | `{ id, name }` |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `compare`, `guide` | where the person was, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `toneId`, `hair`, `eyes`, `brows?`, `beard?` (absent: as the hair), `colours?` (by layer, absent: the list's first colour), `fades?` (strength by slot, 0 to 1). Every colour is the id of one in its list: `toneId` in `tones`, `hair`, `brows` and `beard` in the hair list, `eyes` in the eyes list. An id that is no longer there shows the list's first colour.

## Formats

- **2**: characters and layers kept the colours themselves (`"hair": "#9e4324"`, and `colour` on a layer), and there were no lists.
- **3**: colour lists. A kit of format 2 gets them when it is opened: the colours that were offered, then the ones its layers and characters have. Their ids are the list's id and the colour, `hair-9e4324`, so the same file always gives the same ids. A colour added in the app gets a random id.
- **4**: `keep` and `darkens` on layers. Nothing changes in a kit of format 3.
- **5**: `blend` and `opacity` on layers, in place of `darkens`, which becomes `blend: "multiply"`.

In the browser, kits are, from format 3 on, kept under `doc:<id>`; `kit:<id>` is what an older app kept, read once and left alone.

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, now 3 (2: a layer's `source` can be `keep`, which has no material; 3: a layer in the stack says `blend` in place of `multiply`), and says `slots`, `options` and `presets`. What each field is for is in the README beside it. It has the colour lists that are used, and characters and ramps go by colour id.
