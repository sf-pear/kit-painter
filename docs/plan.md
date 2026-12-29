# Kit Painter plan

Last updated 29 December 2026. Research behind it: [drawing apps comparison](research-kit-painter-vs-drawing-apps.md), [how people make character kits](research-how-people-make-character-kits.md).

## What it is for

Draw a character part once in grey, and get it in any colour. Import art you already have, tune the colours to your game, and export a character builder that looks the way you want.

## Decided

**Product**
- Free, and complete without an account. It draws people to Pixel Forge, which is the paid product.
- Painted 2D art comes first. It must also work for pixel art, later.
- One kind of kit, two editors: painted (this app) and pixel (Pixel Forge). Slots, options, presets and colour lists work the same whichever editor draws them. What is settled here is the base for improving Pixel Forge's kits, so nothing here may clash with what they already store.
- The words are Pixel Forge's: slot, option, preset, "Show only this". A layer is only a drawing inside a slot, such as the front and back of hair.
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

On `main`: materials as data, the Materials window, Levels per drawing, bulk image import, exports as coloured PNG, Ren'Py, Picrew and PSD, the Ready-made faces starter kit, dodge and burn, Liquify, and eyes in parts (described below).

## Next: the character builder, in steps

The aim: draw a slot once, see it on many characters while you draw, and let a game make endless characters that all look right.

**True for every step**
- Kits you have open and look the same as before. New things start at "as it was drawn".
- A step is done when its Godot export matches the app. The other exports either show it or say what they leave out.
- Rules live in the kit's data, never in a screen, so Pixel Forge and a game can follow the same ones. New panels are files of their own.
- Code moves, colours and fades what is painted. It never adds drawing: no shadows or marks made by code.
- One step at a time, each tried before the next.

### Step 1. Colour lists
- The kit has its own lists: skin, hair, eyes, eyeball, pupil, and one for each accessory or clothing slot. Add, change, name, delete.
- Draw's right panel shows the list for what is being painted. Skin is always one tap away.
- Eyebrows and beard use the hair list, and match the hair until changed.
- Build, Random and Compare use the lists. Exports carry the listed colours and nothing else.
- New kits start with three per list. Older kits keep the colours they were offered and the ones their characters wear.
- The pupil and its shine become one slot with two layers, in new kits and the starter kit.
- `scripts/make-starter.mjs` still makes the old eyes and would overwrite the starter kit: bring it up to date.

### Step 2. The builder in the side panel
- The right panel holds what Build has now: every slot with its options, its colours and its strength. It replaces the bottom panel.
- "Show only this" stays on until it is turned off, from a button, the slot's menu, Alt-click on the eye, or holding the eye on a touch screen, as in Pixel Forge.
- The left side keeps only the brush.
- The panel folds away, so an iPad has room to paint.
- To settle by trying it: whether the Equipped list is still needed beside it, and whether Build stays as a view of its own.

### Step 3. Test characters
- Four characters along the bottom that follow every stroke. Random rolls them again, Keep holds one, a tap puts one on the canvas.
- Saved characters (presets) are picked from there too.

### Step 4. Face sliders
- Eyes: height, spacing, size. Eyebrows: height, spacing. Nose: height, size. Mouth: height, size. Ears: height, size.
- The middle of a slider is the face as it was drawn. Its ends are the kit's limits, set by dragging on the face guide, so no slider can leave what looks normal for that style.
- Everything under the Eyes heading moves as one, the opening with it. Spacing moves the two eyes apart or together, so a slot must know it is a pair.
- Eye spacing is only a smidge either way: more looks wrong at once. Its limits start very small.
- Only moving and scaling. Changing the shape of a jaw would need bending the picture: not in this step.
- The slot being painted is shown where it was drawn, so a stroke always lands where the pen is.
- Ageing and freckles have their strength slider already. They join the same list.
- To find out: how far an eyelid's painted skin can move before its edge shows on the face.

### Step 5. Random characters with rules
- **Odds:** each slot and option can be common, rare or never.
- **Sliders:** most characters land near the middle, few near the limits.
- **Matches:** eyebrows and beard follow the hair, as now. Pairs that must not meet can be ruled out.
- **Locks:** keep some things and roll the rest.
- **A number for each character:** the same number and the same kit give the same character, in the app and in the game.
- Each slot can say what a player may do with it: choose at the start, change any time, or never take off again (a scar, a tattoo).

### Step 6. The game side
- **Godot:** a ready scene and script beside the pictures: set an option, a colour, a strength or a slider, or make a character from a number. Today the export gives the pictures, ramps, shaders and `kit.json`, and the game's maker writes the rest.
- **PNG, Ren'Py, Picrew, PSD:** colours are baked in. Sliders and strength would be baked as one character has them.
- **Spine:** slots, options and places map well to its slots, skins and attachments, and its editor imports a skeleton as JSON. Colours would be baked, since our ramps need our own shader. Needs a trial with the real program before it is promised.

**After these:** "Try it", a view that shows only what a player could change; then the same builder in Pixel Forge, for pixel kits too.

## The first three features, all built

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

### 3. Eyes in parts (built)

**What there is**
- New kits and the starter kit have a group, **Eyes**: Eye whites, Iris, Pupils, Eye shine, Eyelids, Eyelashes. A category's group is set in its settings; any categories can share one.
- Eyelids has a layer that is an **Opening**: never shown itself, it cuts the layers clipped to it (`mask` and `clip` in the kit). An empty Opening cuts nothing. What is cut off stays faintly visible while you draw it or the opening.
- Eye shine is above the pupil, so any pupil goes with it. Whites and pupils have materials and colours of their own.
- The beard has a colour of its own, like the eyebrows; both match the hair until changed, and always do in Random.
- A category can have a **strength** set per character (`fades`): the starter's Face lines and Freckles do.

**Decided**
- Lids stay painted in skin, above the eyeball. Lashes are part of the painted lids; Eyelashes is for extra ones.
- No lid shadow layer, and none made by code: a shadow on the eye is painted.
- Kits from before are not converted. They look and export as they did.

**Exports**
- Godot: openings are PNGs, listed under `openings`; the shaders have a `mask`. Checked in Godot 4.7 (Compatibility) against the app.
- PNG and Ren'Py: each white, iris, pupil and shine once per eye shape. Strength is not in these files.
- Picrew: cut to the eyelids the character wears, at the strength it has. PSD: the same.

**The starter kit**
- The iris had holes where its pupil and shine were cut out. They are filled from its own painted pixels, so a narrow pupil doesn't show a gap.
- The four first eyelids had no opening: it was worked out from their painted ring.
- Freckles are a stand-in drawn by code, to be painted over. Vitiligo, scars and the other code-drawn pieces were left out.
- Eyebrows are lightened with Levels; the drawings are as they were painted.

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
- Now part of step 5. Examples: set at creation (eye shape), can change (hairstyle, earrings, beard), permanent once gained (scars earned in play, tattoos).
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
- Pixel art drawn in grey and coloured through the same ramps. Not worked out yet.
- Differences to settle: its kits have no colour lists (a colour is a drawn option), a slot there holds one picture where ours can hold several layers, and its kits stop at 512 pixels.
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
