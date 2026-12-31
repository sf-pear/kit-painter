# Kit Painter plan

What the app does and where it is going, as functions. The interface and the order of work are in [ui-plan.md](ui-plan.md). Trimmed 30 December 2026: what is built is no longer described here, the code and `docs/kit-format.md` say it. Research behind it: [drawing apps comparison](research/kit-painter-vs-drawing-apps.md), [how people make character kits](research/how-people-make-character-kits.md).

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
- In the palette window the strip goes from black, through the shades, to white, and stays still. A shade's box is dragged along it: toward dark its colour gets darker, toward light lighter, the same as its Value slider. The grey it is painted with never changes, and shades never cross. A tap on the picked shade's box renames it. "Reset shades" puts a colour's shades (and those linked with it) back as the palette has them.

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

On `main`: colour lists, layers that keep their colours with blend and opacity, the builder in the side panel, test characters, the Kit tab, what the player can change, materials as data, the Materials window, Levels per drawing, bulk image import, exports as coloured PNG, Ren'Py, Picrew and PSD, the Ready-made faces starter kit, dodge and burn, Liquify, and eyes in parts.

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
- Fill.
- Stabiliser, pressure to opacity, more undo steps.
- Removing something from a drawing, like a button from a shirt. Two tools, neither needing AI: a clone stamp (paint with a copy of a nearby spot), and Heal on a lasso selection (the area is filled in from what is painted around it). An AI fill is possible in a browser but means a large download: only if these two fall short.

**What a player may change in the game**
- Now part of step 5. Examples: set at creation (eye shape), can change (hairstyle, earrings, beard), permanent once gained (scars earned in play, tattoos).
- A glamour: a second saved look for the same character, with its own rules about what it may hide or change.

**Brush engine**
- The app's brushes are MyPaint's own (public domain): Ink, Solid, Soft paint, Airbrush, Pencil, Charcoal and Chalk, painted by Hokusai (MIT or Apache-2.0) as WebAssembly. `engine/` builds it, `src/paint/mypaint.ts` drives it, and Pixel Forge could use both as they are. The eraser, dodge, burn and liquify stay ours: MyPaint has no such tools.
- Learned: greys, see-through edges, Mirror and undo all hold. The grain of the dry brushes is made of tiny dabs, so they stay fine-lined: made much bigger they turn to blobs. A big charcoal needs a brush of its own.
- Still to find out: how it feels with a real pen on an iPad. Not made: making or changing a brush in the app.
- Your own brushes open from the + in the brush list: MyPaint's `.myb` files (all three versions) and sets of them as a `.zip`. `src/brushes/reading.ts` reads them, `src/brushes/own.ts` keeps them. They are kept in the browser for every kit and never inside one: a brush is a tool, a kit holds what was painted, and a set belongs to who made it.
- A `.png` opens there too, as a brush that stamps it: dark paints, light and see-through don't. `src/paint/stamps.ts` paints with it, on the same footing as the MyPaint engine (`Painter` in `src/paint/mypaint.ts`), so Mirror, undo and layers that keep their colours work alike. It is TypeScript and not part of `engine/`: that engine only makes round and oval dabs, and shares nothing with a stamp but where the pen went. Soft edge isn't shown for these: a picture's edge is its own.
- Photoshop's `.abr` files open there too, alone or in a zip, those from before Photoshop 7 as well (`src/brushes/abr.ts`). They stamp: tip, size, spacing, angle, roundness, flips, scatter, count, flow, opacity, paper, and what answers to pressure, tilt, direction, fading or chance. Left out: the second brush of a dual brush, wet edges, noise, colour changes, the airbrush's build-up, a pen's wheel or turn, and how exactly the paper mixes. Bristle and eroding tips have no picture: those brushes are named and don't open. Never compared with Photoshop itself, only with ag-psd's readings of its test files.
- Krita's `.kpp` files and `.bundle` sets open there too (`src/brushes/kpp.ts`): its Pixel brushes, with their tips and papers, and its MyPaint brushes. Written from the files and Krita's manual: Krita is GPL, so its code was not used. Of Krita's 117 default brushes 73 open, and most look like the stroke on their own icon. The others are named: smudging, spraying, bristle and other kinds, erasers, those that blend (dodge, multiply), and SVG tips. Left out: the second brush that masks a tip, sharpness, softness, colour changes, and how the paper answers to the pen. A `.kpp` alone often lacks its tip, which is in its bundle. Not tried with real files: MyPaint brushes from Krita, and tips kept inside a Krita 5 preset.
- What a MyPaint brush can't do here: change hue or saturation while painting (a layer is grey), mix pigments, or, on a layer that keeps its colours, rub out or smudge what is there. `softness` and smudge buckets are not in the engine and are left out. Not opened: Procreate's `.brushset`.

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
