# What a kit stores

For anyone who reads or writes a kit: this app, Pixel Forge, a game. Every step that adds something writes it here.

**Rules**
- An id never changes and is never shown. A name is for people. Everything points at other things by id.
- A field an app doesn't know is kept as it is and written back.
- `format` goes up when an older app would lose or misread something. An app refuses a kit with a higher number than its own.

## The kit file (`.kit.json`)

`{ kit, size, doc, pictures }`: `kit` is the format, `doc` is the kit, `pictures` holds each grey drawing as a PNG, by `<option id>:<layer id>`. `size` is from before canvases had two sides; only `doc` says the size.

## The kit (`doc`)

Two fields keep their first names in the file: `parts` are the **slots**, `saved` are the **presets**.

| Field | What it is |
|---|---|
| `format` | the number of this format |
| `name`, `width`, `height` | the kit's name and its canvas in pixels |
| `tones` | skin tones: `{ id, name, colour }` |
| `materials` | how grey becomes colour, see `src/paint/ramp.ts` |
| `parts` | slots: `{ id, name, layers, options, canBeEmpty?, many?, group?, fades? }` |
| `parts[].layers` | `{ id, name, material, mask?, clip? }`. `mask`: it is an opening. `clip`: the id of the opening that cuts it |
| `parts[].options` | `{ id, name }` |
| `stack` | every layer's id, back to front |
| `character` | the character on the canvas |
| `saved` | presets: a character with an `id` and a `name` |
| `levels` | Levels by drawing, `<option id>:<layer id>` |
| `imports` | which drawing an image file went to, by path |
| `partId`, `layerId`, `compare`, `guide` | where the person was, and the drawing guide |

A character: `picks` (by slot: an option's id, `null` for left off, a list where several can be worn), `toneId`, `hair`, `eyes`, `brows?`, `beard?` (absent: as the hair), `colours?` (by layer), `fades?` (strength by slot, 0 to 1).

## The game file (`kit.json` in the Godot export)

It has a `format` of its own, now 1, and says `slots`, `options` and `presets`. What each field is for is in the README beside it.
