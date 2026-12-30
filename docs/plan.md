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
- A material has: a name, a colour source (skin tone, hair colour, eye colour, eyebrow colour, its own colour, or none), points along the grey scale, up to five named places, opacity and blending.
- Each material keeps its own settings (skin, lips, hair and so on). No single flattened look.
- Today's materials are the defaults and look the same as now. Fabric, Leather and Metal are added for clothes.
- People can add their own materials.
- A layer is either **Greyscale** (drawn in grey and coloured through a colour list, as every layer is now) or **Keep colours** (the picture's own colours, never recoloured). Keep colours is for coloured tattoos and multicoloured pieces, and for anything that is always one colour: draw it that way. These pictures come in through import, which asks Greyscale or Keep colours for each; the brushes stay grey. Greyscale is the default, so kits from before don't change.
- A place is dragged along the ramp, on the strip or by its box below, which shows the colour it has now in every colour of the material. Its colour goes with it and the points on both sides spread; places never cross. Where a place is, is the same for every colour. Moving one changes what finished drawings look like. The other points, and adding, naming and deleting them, are under More.

**Tuning**
- The whole strip is the **Ramp**, over the greys it is painted in, numbered 1 (black) to 9 (white). The words are Value, Saturation, Temperature and Hue, in the colour picker too.
- Five named places, the same on every material that has them: Occlusion shadow, Core shadow, Halftone, Base, Highlight. They are picked and dragged. Shading on skin, the iris and the pupil have fewer; tattoo ink has only Base. Makeup has all five: the shade says how dark it is, and how much is painted says how strongly it covers.
- One rule: what is picked is what changes. A place, for All colours or for one, with three sliders: Value, Saturation, Temperature. One colour is tuned on top of what is shared, and later shared changes still reach it. "Same as the others" clears it.
- A change fades into the points between two places. Untouched, a material is exactly what it was. The white catchlight in the iris is never tuned.
- The preview is the kit's own character in every colour of the material, and once in grey. It follows the drag, and one drag is one undo step.
- Painting has a swatch for each named place, and a slim ramp under them for the shades between: tap or drag anywhere, and a tap near a named place lands on it.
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
- No support for older kits while nobody uses the app: only the current starter has to work. New things start at "as it was drawn".
- A step is done when its Godot export matches the app. The other exports either show it or say what they leave out.
- Rules live in the kit's data, never in a screen, so Pixel Forge and a game can follow the same ones. New panels are files of their own.
- What the kit stores is written down in `docs/kit-format.md`. Each app keeps fields it does not understand.
- Names are for people, ids are for games: renaming something never breaks a saved game.
- Changes to the kit's lists and rules can be undone, as painting can.
- Code moves, colours and fades what is painted. It never adds drawing: no shadows or marks made by code.
- One step at a time, each tried before the next.

### Step 0. Groundwork (small, built)
- `kit.json` gets a format number, an id beside every name, and the words slot, option and preset.
- A kit file from a newer app is refused with a message, so an older copy never drops part of it without a word.
- `scripts/make-starter.mjs` still makes the old eyes and would overwrite the starter kit: bring it up to date.
- The pupil and its shine stay two slots, as they are now (the owner's choice, after looking at other builders). The shine is drawn once and sits on every pupil, so a kit can offer round, slit or goat pupils without redrawing it. A kit with one shine simply has one option.

### Step 1. Colour lists (built)
- The kit has its own lists: skin, hair, eyes, eyeball, pupil, clothes, accessories. A layer points at the list it uses, and a slot can be given a list of its own.
- A slot with several coloured layers has a colour for each layer: a jacket and its trim.
- A colour is an id, a name and a colour, as a skin tone is. Characters keep the id, so changing a colour changes everyone who wears it.
- Add, change, name, delete. Deleting a colour that characters wear says how many and moves them to one you pick. A list's last colour stays.
- Draw's right panel shows the list for what is being painted. Skin is always one tap away.
- Eyebrows and beard use the hair list and sit under Hair colour in Build, each with a lock. Locked, they are the hair's colour, and one picked for them is picked for the hair. Unlocked, they start from the colour they had.
- Build, Random and Compare use the lists. Exports carry the listed colours and nothing else, and PNG and Ren'Py say how many pictures they will make.
- New kits and the starter have four colours per list, skin tones too: a simple palette to start from.

### Keep colours layers (small, built, being tried)
- A layer's settings and the import table offer Greyscale or Keep colours. The app, Godot and every other export show a Keep colours layer as it is.
- To try: how a coloured tattoo sits on shaded skin, with and without the darkening the ink uses.

### Trial: face sliders (done, thrown away)
- Every eyelid on every face and skin tone, the noses and mouths too, and two moved faces in Godot. **Sliders work: step 5 goes ahead.** Numbers are for a 768 canvas.
- **Does a moved eyelid's edge show?** Not on plain skin. It shows by the nose, where the lid's skin covers the nose's shading: a pale notch when the eyes are 8 closer, slight at 4.
- **How far is too far?** What goes wrong is slots running into each other. These held up in six mixes of the limits, on four faces:
  - Eyes: 8 up or down, 10% bigger or smaller, 3 closer or 3 apart.
  - Eyebrows: 4 up or down, on top of following the eyes.
  - Nose and mouth: 5 up or down, 10% bigger or smaller. A low nose already touches a high mouth.
- **What a slot stores:** its limits; what it follows; whether it is a pair, split at the middle line; one centre (two for a pair), the same for all its options, or eyes jump when the eyelid changes.
- **What follows what:** the eyebrows follow the eyes up, down and sideways. Facial hair follows the mouth up and down, or the lips cover the moustache. Face lines and cheek tattoos stay put, and look fine within the limits.
- **Godot:** a pair is two sprites of the same picture, each showing half. "Fix Alpha Border" must stay on, or resized lids get a pale outline. Then it matches closely, not to the pixel.

### Blend and opacity for coloured pictures (built, being tried)
- A Keep colours layer has a Blend (Normal, Multiply, Overlay, Soft light) and an Opacity, in Draw's left panel and in the slot's settings. They replace "Darken what's under it", which became Multiply.
- Seen on rough test tattoos: Overlay and Soft light nearly vanish on pale skin and turn black lines pale; Multiply nearly vanishes on deep skin; Normal a little see-through reads on every tone. To judge on a painted rose.
- Godot, PSD and Picrew (for the character on the canvas) show every blend. Ren'Py has only Multiply, and its file says so. PNGs name the blend in the README.
- Later, if missed: saving your own settings by name.

### Step 2. The builder in the side panel (built, being tried)
- The right panel holds what Build has now: every slot with its options and its strength. It replaces the bottom panel.
- Every slot and folder has a Show only button beside its eye. It shows that slot or folder with the pinned folders; again, and everything is back. An eye turned on meanwhile adds to what shows.
- Folders are all alike, and the kit keeps them: their names, their order and which are pinned. A folder can be empty. Slots go in by dragging or by their menu; one in no folder is listed outside the folders. The slot picker on top is grouped by the same folders.
- A pinned folder keeps showing while something else shows alone. Base (Face, Body, Ears) is only the one that starts out pinned. What is pinned can still be hidden by its eyes, its menu or Shift+S; it stays so from slot to slot, until it is shown or Whole character is picked.
- The left side keeps the brush, and the colour of the layer being drawn, right above the shades it gives (moved from the right on 2026-12-30). A layer that keeps its own colours has neither. It also has the grey picture of what is being drawn (the owner wants it there, big).
- Every slot, folder, layer, option, colour and test character has a menu, on a right-click or its "⋯" button; so has the canvas, where a finger or pen held still is drawing and never opens it. What the canvas menu does has a button too.
- The panel folds away. Narrow and upright screens wait: later, borrow Pixel Forge's layout for them.
- Two sections, each with its own bar: what the chosen slot can wear, and the slots as a list of layers, as in Photoshop: an eye, a small picture and a name a line, a slot's layers under it. "Just this" follows it to the next slot.
- Slots with nothing on stay listed, faint, saying None. To settle by trying it: whether Build stays as a view of its own (only it has Save picture, the character's name and the kept characters).

### Step 3. Test characters (built, being tried)
- The rule: **what is being drawn stays, everything around it can change.**
- Four people under the canvas, one per skin tone at first, as different as the kit allows. All wear the option being drawn and follow every stroke. They took the place of the skin tone cards; skin is an ordinary colour choice of the slots painted in it.
- The character on the canvas is one of the four. A tap puts another there, and what is changed on the canvas stays with that person.
- Random rolls the others, not the pinned ones nor the one on the canvas. The dice on the canvas changes that one around the slot being drawn.
- Compare (P) opens where the canvas is: the one option being drawn on nine people, no two alike, with both sidebars still there. Another option tapped on the right shows on all nine. The same people stay until Random. A beard is left off while faces are looked at.
- One switch under the canvas: Whole character or Just this (S). The base and the slot being drawn always show. Beside it Colour or Grey (C). Drawing starts on Grey and only the slot: the people below show it in colour.
- The people are kept with the kit (`cast`).
- Still to do: presets picked from there; measured on the iPad.

### Step 4. Random characters with rules
- **Odds:** each slot and option can be common, rare or never.
- **Matches:** eyebrows and beard follow the hair, as now. Two options that must not meet can be ruled out. When rules leave nothing to pick, the slot is left off if it can be, or the newest rule gives way with a warning.
- **Locks:** keep some things and roll the rest.
- **A number for each character:** the same number and the same kit give the same character, in the app and in the game. This needs dice of our own in whole numbers, written once for the app and once for Godot (whose own may change), with test numbers both must pass. Each slot rolls by its id, so a new slot or option leaves the other slots alone.
- When a slot gains an option, some old numbers give another character. A game that must keep a character saves the character, not the number.
- Each slot can say what a player may do with it: choose at the start, change any time, never take off again (a scar, a tattoo), or hidden from the player (an eye shine with one option). The game enforces it.

### Step 5. Face sliders
- In this order: height of the eyes, eyebrows, nose and mouth; then size; then eye spacing. Ears if they are missed.
- The middle of a slider is the face as it was drawn. Its limits are kept with the kit's rules, checked on every face shape, and can be set by dragging on the face guide.
- Everything under the Eyes heading moves as one, the opening with it. Another slot can be told to follow a feature, as glasses follow the eyes.
- For spacing and size a pair is split at the middle line, each side about its own centre. Something painted across the middle can't use spacing.
- Eye spacing is only a smidge either way: more looks wrong at once. Its limits start very small.
- Only moving and scaling. Changing the shape of a jaw would need bending the picture: not in this step.
- While you draw, the canvas has every slider in the middle, so a stroke always lands where the pen is. The test characters show the sliders.
- Random characters use them: most land near the middle, few near the limits. Ageing and freckles join the same list.
- For pixel kits a slider only moves, by whole pixels.

### Step 6. The game side
- **Godot:** a ready scene and script beside the pictures: set an option, a colour, a strength or a slider, make a character from a number, save and load one. The same names for things as Pixel Forge's own Godot script. Today the export gives the pictures, ramps, shaders and `kit.json`, and the game's maker writes the rest.
- **PNG and Ren'Py:** as drawn, at full strength, sliders in the middle. **Picrew and PSD:** as the character on the canvas has them.

**After these:** "Try it", a view that shows only what a player could change; then the same builder in Pixel Forge, for pixel kits too.

## The first three features, all built

### 1. Dodge and burn (built)

**What you see**
- Two more buttons beside the eraser: Dodge (O) and Burn (Shift+O).
- They use the same Size, Soft edge and Strength sliders. Dodge and burn remember their own Strength and start at 20%, because the brush's 100% would go straight to black or white.
- One stroke changes a spot by the Strength once, however slowly you draw or cross your own line. Another stroke goes further.
- Only what is already painted changes. Nothing is added outside it, and see-through edges stay as they are.
- Mirror, pen pressure (size) and undo work as they do for the brush.

**How it works**
- Burn moves each grey towards black by the Strength; dodge moves it towards white. The material's ramp then gives the colour, so a burn on skin is that skin's shadow in every tone, and a burn on hair is that hair's shadow.
- Example: 20% burn takes skin from its Base (0.86) to about 0.69, which is halfway between its Core shadow and its Halftone.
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
- The beard has a colour of its own, like the eyebrows; both are locked to the hair until unlocked, and always are in Random.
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
- Spine: slots, options and places fit it well, and its editor imports a skeleton as JSON. Colours would be fixed and the eyes baked per eyelid, since it has neither our ramps nor painted openings, and using it in a game needs a Spine licence. Nothing promised before a trial with the real program.
- Assembled character PNG and RPG Maker face sheet.
- Unity and Ren'Py shaders beside the Godot ones.
- Sprite sheets, once there are animation frames.

**Drawing tools**
- Move, scale, rotate and flip the lasso selection; fill.
- Stabiliser, pressure to opacity, more undo steps.
- Removing something from a drawing, like a button from a shirt. Two tools, neither needing AI: a clone stamp (paint with a copy of a nearby spot), and Heal on a lasso selection (the area is filled in from what is painted around it). An AI fill is possible in a browser but means a large download: only if these two fall short.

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

**The kit inside Pixel Forge** (Sabrina, 2026-12-30, thinking aloud; nothing decided)
- The character builder feels like its own thing, yet it would reuse much of Pixel Forge's code. Could it be an integration instead of a separate app?
- Inside Pixel Forge, the kit could be something you switch on and off: for the whole app, and also per game, since a game may not need it.
- Pixel Forge already has switches like this (`src/lib/features.ts` there): Packs, Ideate, Generate, one line each, saved with the account. The kit is not one of them, and no switch is per game yet. A game does keep its own settings (game presets), so a per-game switch has a place to live.
- No code is shared today. Each app has its own `kit.ts`: Pixel Forge's is a kind of asset inside a game, with accounts and sync; this one stands alone in the browser. The differences are listed above.
- The wider thought, shared packages for all the apps, has its own note beside the apps: `~/tdh/shared-packages.md`.

**Other**
- Normal maps, so lights in the game can shade a character.
- Save to a file on disk, or a reminder to export, since work lives in the browser.
- A line in the export's README and `kit.json` saying what made it.
- A short clip of the tuning screen posted to Godot and Ren'Py communities, to see who wants it.
- Another use for the app: a tattoo artist draws a design and sees it on every skin tone.

## Open questions

- The starter kit is a bust. Should there be a half body or full body one too?
- Does the shared materials code live in Kit Painter, in Pixel Forge, or in its own package?
- Does Kit Painter stay its own free app, become a part of Pixel Forge that can be switched off (per account, per game), or both from one shared package?
- Lips and eyes use different maths today. How close must they stay to the current look once they move to the shared model?
