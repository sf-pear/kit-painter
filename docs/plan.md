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

## Built

On `main`: materials as data, the Materials window, Levels per drawing, bulk image import, exports as coloured PNG, Ren'Py, Picrew and PSD, the Ready-made faces starter kit, dodge and burn, and Liquify (features 1 and 2 below).

## Next: three features, in this order

Features 1 and 2 are built; 3 is planned, not started. Features 1 and 2 only change the greys of a drawing, so kits and exports stay as they are. Feature 3 changes what a kit can hold.

### 1. Dodge and burn (built)

**What you see**
- Two more buttons beside the eraser: Dodge (O) and Burn (Shift+O). They are also in the canvas's right-click menu.
- They use the same Size, Soft edge and Strength sliders. Dodge and burn remember their own Strength and start at 20%, because the brush's 100% would go straight to black or white.
- One stroke changes a spot by the Strength once, however slowly you draw or cross your own line. Another stroke goes further.
- Only what is already painted changes. Nothing is added outside it, and see-through edges stay as they are.
- Mirror, pen pressure (size) and undo work as they do for the brush.

**How it works**
- Burn moves each grey towards black by the Strength; dodge moves it towards white. The material's ramp then gives the colour, so a burn on skin is that skin's shadow in every tone, and a burn on hair is that hair's shadow.
- Example: 20% burn takes skin from its Base (0.86) to about 0.69, which is its Shadow swatch (0.7).
- A stroke is collected in a mask, and the result is always worked out from the drawing as it was when the stroke began. This keeps one stroke even and stops rounding errors from adding up.

**What changes**
- `src/paint/retouch.ts` (new): the grey maths, with no screen code, so it can be tested alone.
- `src/paint/surface.ts`: `Brush.erase` becomes a `kind` (paint, erase, dodge, burn), and the stroke mask is added.
- `src/App.tsx`: brush, eraser, lasso and move are separate on/off states today. They become one chosen tool first, so that features 1 and 2 don't add more.
- `src/icons.tsx`, `src/copy.ts`: two icons and two names.
- Kit data and exports: nothing.

**Risks**
- Some greys have no room to move. The ends of several ramps are flat (skin above 0.94, Shadow above 0.84), so dodging there shows nothing. That is right for the material but can feel broken.
- The same Strength looks stronger on one material than another. The 20% start needs judging by eye on skin, hair and lips.
- With Levels on, the stored grey is changed, not the shown one. Greys that Levels cuts off to black or white may show no change.
- A large soft brush on a 2048 canvas must keep up with the pen, so only the touched area is redrawn. Measured with a mirrored 300 px brush: about 4 ms a step, and about 0.1 s once when the stroke begins.

**Tests**
- Automatic (`npm test`), with Node's own test runner and no new dependency: see-through pixels and alpha never change; burn never lightens and dodge never darkens; crossing your own stroke equals one pass; a mirrored stroke is symmetrical.
- In the app: burn a cheek and look at all four tones, then hair and lips; undo and redo; a kit with Levels on; a second finger cancelling a stroke.

### 2. Liquify (built)

**What you see**
- One more button, Liquify (W). Drag, and the paint under the brush moves with it.
- Size is the area, Soft edge is how gently the push fades out, Strength is how closely the paint follows.
- Smirk: right-click a mouth, Duplicate, push one corner up. Smile: the same with Mirror on. Use as guide shows the original faintly underneath.
- It works on the chosen layer only, like every other tool. Undo takes back one push.

**How it works**
- It is only an editing tool. The result is ordinary pixels in that option's drawing. Nothing is warped when the game runs, and exports don't change.
- **Limiting softness.** Moving pixels again and again blurs them, so pushes don't move pixels that were already moved. The app keeps the drawing from before the first push and a map of how far each spot has moved. Every push changes the map, and the picture is redrawn once from the original.
- That holds over many strokes on the same layer. It starts afresh when you paint, undo, or change layer or kit; each fresh start costs one slight softening.
- Redrawing uses a sharp filter (bicubic). Pixels that haven't moved are copied exactly.

**What changes**
- `src/paint/push.ts` (new): the movement map and the redrawing, with no screen code.
- `src/paint/surface.ts`: each layer holds the original and the map while it is being pushed, and drops them when anything else changes it. `src/paint/painting.ts` makes sure only one layer does.
- `src/App.tsx`, `src/icons.tsx`, `src/copy.ts`: the tool itself.
- Kit data and exports: nothing.

**Risks**
- Hard pushes can fold or smear the paint. Each step moves less than a small part of the brush's width, and the edge always fades a little, even at Soft edge 0.
- Thin lines such as lashes still soften or thicken when stretched far. Redrawing them is better there.
- On the mirror line the two sides must be worked out together, or the middle drifts to one side.
- Edges can go dark if see-through pixels are mixed in as black, so grey and alpha are weighted together.
- Memory: the map is about 5 MB for a bust and 34 MB for a 2048 canvas. Only one is kept.
- Speed: a mirrored 300 px brush on a 2048 canvas takes about 28 ms a step on the desktop it was built on. An iPad may lag there.
- A mouth drawn on several layers needs a push on each one. Pushing all of an option's layers together can come later.

**Tests**
- Automatic: a push of no distance changes nothing; pixels outside the brush stay identical; mirrored pushes are symmetrical; 50 small pushes stay sharper than redrawing 50 times; pushing right and then back returns close to the start.
- In the app: make a smirk and a smile from a starter mouth, at 100% and zoomed in, in all four tones; check the original option is untouched; undo and redo; a 300 px brush on the largest canvas.

### 3. Eyes in three parts

**What you see**
- New kits get these categories in place of Eyeball and the skin-coloured lids:

| Category | Layers, back to front | Colour |
|---|---|---|
| Eye whites | White | Its own, near white to start |
| Iris | Iris, Catchlight | Eye colour; the catchlight stays white |
| Pupils | Pupil | Its own, near black to start |
| Eyes (the shape) | Opening, Lid shadow, Lashes | Opening has none; Lid shadow follows the skin; Lashes are ink |

- Eyelashes stays as a category you can add, for extra lashes over any shape.
- The Opening is painted like anything else, but shows no colour. What you paint is where the eye shows through; the rest of the whites, iris and pupil is cut off.
- Any shape goes with any whites, iris and pupil. No lid has to match the face: the face itself shows around the opening.
- The Catchlight sits above the pupil, otherwise the pupil would cover it.

**Drawing flow**
1. Paint whole whites, iris and pupil, bigger than the eye needs. With Mirror on, both eyes are done at once.
2. In Eyes, paint the Opening. What it cuts off stays faintly visible while you work on it or on a clipped piece.
3. Paint Lid shadow and Lashes on top.
4. For another shape, Duplicate and change the opening; Liquify helps here.
- All irises and pupils must share one position to be swappable. Use as guide covers this.
- An empty Opening cuts off nothing, so a new kit never looks broken.

**Build tab**
- Whites, irises, pupils and shapes are each a row of tiles. Eye colour stays where it is. Whites and pupils get colour swatches of their own.
- Random keeps whites and pupils in the kit's colour most of the time, so not every face gets red eyes.

**What changes in the kit**
- A layer can be marked `mask` (an Opening), and a layer can have `clip`, the id of the mask that cuts it. A category with an Opening is worn one option at a time.
- A layer can have `palette`, the colours offered for it. Without one it gets today's clothes colours.
- If the mask is deleted, the layers it cut are shown whole.
- In category settings: Opening is a choice in a layer's material list, and other layers get "Clip to". A layer added to a clipped category is clipped too.

**What changes in the code**
- `src/kit.ts`: the three fields, the new categories, reading and checking them, `stackOf`, Random.
- `src/paint/tone-map.ts`: a second picture, the mask, whose alpha multiplies the layer's.
- `src/App.tsx`: the faint cut-off part, and the Build swatches.
- `src/PartSettings.tsx`, `src/LayerOrder.tsx` (Openings left out), `src/import-names.ts` (pupil, white and iris go to the new categories), `src/copy.ts`.
- `src/bake.ts` and every export.

**Godot export**
- The Opening is exported as a PNG per eye shape. In `kit.json` it is marked `"mask": true` and is not drawn; each clipped layer says which one cuts it, `"clip": "Eyes/Opening"`.
- Both shaders get a `mask` texture that multiplies the alpha, declared `hint_default_white`: with no mask set, nothing is cut, so projects using the old export keep working.
- The game sets the mask on the whites, iris and pupil whenever the eye shape changes. The README says how.
- Godot's own `clip_children` would also do it, but it needs those sprites inside the mask's node. The shader keeps today's rule of one sprite per layer in one flat order.
- Limit: the masks and drawings must be separate full-size textures, not packed in an atlas.

**Other exports**
- Finished pictures can't clip each other, so the cut has to be in the pixels.
- PNG and Ren'Py: each iris, white and pupil once per eye shape. 4 shapes × 3 irises × 6 colours is 72 iris files, where today it would be 18. Changing the eye shape in Ren'Py means changing those attributes too, as skin tone already does.
- Picrew and PSD: cut to the eye shape the current character wears. The README of the Picrew export says so.

**Existing kits**
- Nothing changes in them. A kit with Eyeball and skin-coloured lids opens, looks and exports as before, because nothing in it is marked `mask` or `clip`.
- No automatic conversion: an opening can't be reliably worked out from painted lids. To move over by hand, add an Opening to Eyes in its settings, set the eyeball layers' Clip to, paint the opening, and remove the lids.
- The starter kit keeps its lids at first. Redoing its eyes is separate work, because it needs a painted iris without the shape baked in, and separate pupils.
- A new kit opened in an older copy of the app would show the Opening as grey paint. Only an offline copy that hasn't updated could do this.

**Risks**
- It touches the drawing view, Build and all five exports, so it is much the largest of the three.
- The exports can end up looking different from the app. Each needs its own comparison.
- Painting where the opening cuts off can be confusing. The faint view is meant to solve that and needs trying out.
- Both eyes are one drawing, so two different eye colours on one face is not covered.

**Tests**
- Before starting: save pictures of the old test kit and the starter kit in every tone, and their exports. Afterwards they must be pixel for pixel the same.
- Automatic: reading kits with a missing or wrong `clip`; deleting a mask; Random; which files the PNG and Ren'Py exports name.
- In the app: a small kit with 2 shapes, 2 whites, 2 irises and a round and a slit pupil; every combination in every tone; save, reload, export the kit file and open it again.
- In Godot 4.7: build that character from the export and compare it with the app's own picture, in Forward+ and Compatibility. PNG, Ren'Py, Picrew and PSD: stack the files and compare in the same way.

**To decide before feature 3**
- Lashes on the eye shape (planned, since they follow its edge) or only in Eyelashes?
- Is a Lid shadow layer wanted from the start, or added when needed?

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
- Name tags in the PSD for Meiker and Spine.
- Assembled character PNG and RPG Maker face sheet.
- Unity and Ren'Py shaders beside the Godot ones.
- Sprite sheets, once there are animation frames.

**Drawing tools**
- Move, scale, rotate and flip the lasso selection; fill.
- Stabiliser, pressure to opacity, more undo steps.

**What a player may change in the game**
- Each category carries a label the export passes on; the game enforces it. For example: set at creation (eye shape), can change (hairstyle, earrings, beard), permanent once gained (scars earned in play, tattoos).
- A glamour: a second saved look for the same character, with its own rules about what it may hide or change.

**Brush engine**
- The app's brushes are MyPaint's own (public domain): Ink, Solid, Soft paint, Airbrush, Pencil, Charcoal and Chalk, painted by Hokusai (MIT or Apache-2.0) as WebAssembly. `engine/` builds it, `src/paint/mypaint.ts` drives it, and Pixel Forge could use both as they are. The eraser, dodge, burn and liquify stay ours: MyPaint has no such tools.
- Learned: greys, see-through edges, Mirror and undo all hold. The grain of the dry brushes is made of tiny dabs, so they stay fine-lined: made much bigger they turn to blobs. A big charcoal needs a brush of its own.
- Still to find out: how it feels with a real pen on an iPad. Not made: opening a `.myb` file of your own, or making a brush.

**From PhotoCraft** (MIT or Apache-2.0, https://github.com/storytold/photocraft; its liquify works as ours does)
- Liquify: a "put back" brush, and a freeze mask. If big brushes still lag on an iPad: a coarser map, or the graphics card.
- Undo that keeps only the tiles a stroke changed, within a memory budget. For both apps.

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

- The starter kit is a bust. Should there be a half body or full body one too?
- Does the shared materials code live in Kit Painter, in Pixel Forge, or in its own package?
- Lips and eyes use different maths today. How close must they stay to the current look once they move to the shared step model?
