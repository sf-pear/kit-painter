# Kit Painter plan

Last updated 29 December 2026. Research behind it: [drawing apps comparison](research-kit-painter-vs-drawing-apps.md), [how people make character kits](research-how-people-make-character-kits.md).

## What it is for

Draw a character part once in grey, and get it in any colour. Import art you already have, tune the colours to your game, and export a character builder that looks the way you want.

## Decided

**Product**
- Free, and complete without an account. It draws people to Pixel Forge, which is the paid product.
- Painted 2D art comes first. It must also work for pixel art, later.
- A free starter set of ready-to-recolour parts ships with the app, to use as it is or add to.

**One system for colour**
- Materials are data stored in the kit, with defaults. Nothing about a material's look is fixed in code.
- A material has: a name, a colour source (skin tone, hair colour, eye colour, eyebrow colour, its own colour, or none), steps along the grey scale, a base position, opacity and blending.
- Each material keeps its own settings (skin, lips, hair and so on). No single flattened look.
- Today's materials are the defaults and look the same as now. Fabric, Leather and Metal are added for clothes.
- People can add their own materials.
- Step positions on the grey scale stay stable by default, because moving them changes what existing drawings mean.

**Tuning**
- Sliders use accurate, standard names: Shadow lightness, Shadow chroma, Shadow hue shift, Highlight lightness, Highlight chroma, Highlight hue shift.
- Simple first: basic sliders, then an advanced fold showing the steps as a grey strip above the coloured strip.
- Preview on four characters side by side, with Random and pin, updating live.
- A preset is a saved set of values for all materials. It adds to the per-material settings; it does not replace them.

**Greys of a drawing**
- Levels per layer: Black point, White point, Gamma, and a Fit button.
- Stored as settings, pixels untouched, baked in on export.
- The same panel in the app and at import. No second system.

**Import**
- A wizard: drop many PNGs, the app guesses category, option and layer from names, you correct it in a table shaped like the kit.
- The mapping is remembered, so dropping the same files again updates the drawings.
- Import is the front door: most people arrive with art they already have.

**Export**
- Exports that fit what people really use, not Godot only.
- Coloured full-canvas PNGs per part and colour, with a Ren'Py preset.
- The Godot kit stays as the live-recolour option.

## Being built now

On its own branch, not on `main`:
1. Materials as data
2. Tuning screen
3. Levels per layer
4. Import wizard
5. Coloured PNG export with the Ren'Py preset

## Ideas, not decided

**Import and round trip**
- A linked folder on disk: paint in Krita, see every tone update in Kit Painter on save. Works in Chromium browsers; a desktop build would cover the rest.
- Import a layered PSD directly.
- Pixel art import by palette: list the sprite's colours and assign each to a ramp step, so shades with the same lightness do not merge.

**Colour**
- Start from a palette: load your game's palette and build every ramp from those colours only.
- Per-tone overrides, for very dark or very pale skin where one recipe does not fit.
- Stepped ramps with no blending, for pixel art and cel shading.

**Export**
- Layered PSD grouped by category (Unity, Live2D, Krita; Meiker and Spine with name tags).
- Picrew folder preset.
- Assembled character PNG and RPG Maker face sheet.
- Unity and Ren'Py shaders beside the Godot ones.
- Sprite sheets, once there are animation frames.

**Drawing tools**
- Move, scale, rotate and flip the lasso selection; fill.
- Stabiliser, pressure to opacity, more undo steps.

**Pixel Forge**
- Shared code for materials and ramps, used by both apps.
- "Open in Pixel Forge" for a kit.
- Sync as the paid step.
- Animation frames through the same ramps.

**Other**
- Normal maps, so lights in the game can shade a character.
- Save to a file on disk, or a reminder to export, since work lives in the browser.
- A line in the export's README and `kit.json` saying what made it.
- A short clip of the tuning screen posted to Godot and Ren'Py communities, to see who wants it.

## Open questions

- Where does the starter set come from, and which canvas (bust, half body, full body) does it cover?
- Does the shared materials code live in Kit Painter, in Pixel Forge, or in its own package?
- Lips and eyes use different maths today. How close must they stay to the current look once they move to the shared step model?
