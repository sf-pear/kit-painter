# Kit Painter vs general drawing apps

Research and audit, 29 December 2026. No app code was changed.

## Verdict

1. **Yes, for this one job.** Kit Painter is better than a general drawing app at everything around the painting: live recolour, checking skin tones, keeping parts aligned, naming, and export to Godot.
2. **No, for the painting itself.** Its brush, selection and transform tools are far behind Krita, Clip Studio, Photoshop or Procreate.
3. **Nothing else found does all three:** draw the parts, show the same grey art in several tones at once, and export with a matching shader.
4. **The biggest risk is being a closed island:** one layer imported at a time, no PSD, Godot only, no baked colour PNGs for other engines.
5. **Best next step (my judgement):** bulk import from a drawing app, so artists paint where brushes are good and use Kit Painter for the rest.

## How to read this

- **[code]** I read it in this repository's source.
- **[source]** A research pass opened the linked page and reported what it says. I did not re-open each page myself.
- **[judgement]** My own opinion.
- **[unverified]** Not confirmed; the page could not be opened.

Not checked: I did not run the app; app facts come from reading the code. The repository has no `README.md`. Reddit, Lemma Soft, the RPG Maker forums, Adobe help and meiker.io could not be opened, so nothing from them is cited as fact.

## How people do this today (tutorials and docs found)

All [source].

**Grey painting plus gradient map**
- Krita: [Gradient Map filter](https://docs.krita.org/en/reference_manual/filters/map.html) and [filter layers](https://docs.krita.org/en/reference_manual/layers_and_masks/filter_layers.html). A filter layer colours everything under it, so each part needs its own group and map.
- Photoshop: [Bjango, "Gradient maps"](https://bjango.com/articles/gradientmaps/). An adjustment layer, clipped to a group.
- Clip Studio: [Beginner's guide to gradient maps](https://tips.clip-studio.com/en-us/articles/3759) and [FAQ](https://support.clip-studio.com/en-us/faq/articles/20210134). The default curve is not linear.
- Procreate: [Adjustments, colour](https://help.procreate.com/procreate/handbook/adjustments/adjustments-color). Gradient Map is an adjustment with 2 to 12 colour points; no adjustment-layer form is described.
- GIMP: [Gradient Map](http://docs.gimp.org/3.2/en/plug-in-gradmap.html). Applied to the layer, no options.
- Aseprite: [colour mode](https://www.aseprite.org/docs/color-mode/). Indexed palettes; changing a palette entry recolours every pixel using it.

**Naming and organising parts**
- [Krita Batch Exporter](https://www.gdquest.com/library/plugin_krita_batch_exporter): tags typed into layer names.
- [Photoshop Generator spec](https://github.com/adobe-photoshop/generator-assets/wiki/Generate-Image-Assets-Functional-Spec): layer named `sub/name.png`; duplicate names silently lose a layer.
- [Spine PhotoshopToSpine script](https://github.com/EsotericSoftware/spine-scripts/tree/master/photoshop): `[slot]`, `[skin]`, `[folder]` tags.
- [Ren'Py layered images](https://www.renpy.org/doc/html/layeredimage.html): files named `name_group_attribute`; spaces break matching.

**Alignment**
- Export every part at full canvas size. Ren'Py recommends it; Krita Batch Exporter trims by default and needs `t=no`; the Spine script needs trim off.

**Previewing several tones**
- No drawing app was found that shows one drawing in several tones at once. Closest: [Krita clone layers](https://docs.krita.org/en/reference_manual/layers_and_masks/clone_layers.html) with a filter mask each, set up by hand. [Clip Studio layer comps](https://help.clip-studio.com/en-us/manual_en/180_layers/Layer_comps.htm) show one at a time and are EX only.

**Exporting many layers**
- Krita: [Export Layers script](https://invent.kde.org/graphics/krita/-/raw/master/plugins/python/exportlayers/Manual.html), [Batch Exporter](https://github.com/GDQuest/krita-batch-exporter).
- Photoshop: [Export Layers to Files (Fast)](https://github.com/eboye/Photoshop-Export-Layers-to-Files-Fast), a third-party script.
- Aseprite: [command line](https://www.aseprite.org/docs/cli/), `--save-as out-{layer}.png`.
- GIMP: [Batcher plugin](https://github.com/kamilburda/batcher).
- Procreate: [Share layers](https://help.procreate.com/procreate/handbook/layers/layers-share); files come out as `Artwork-1`, `-2`.
- Clip Studio: no built-in all-layers export found; an [auto-action](https://assets.clip-studio.com/en-us/detail?id=2302636) does one layer per run.

**Engine side**
- Godot: [GDQuest gradient map shader](https://gdquest.com/tutorial/godot/shaders/gradient-map/); [shading language](https://docs.godotengine.org/en/stable/tutorials/shaders/shader_reference/shading_language.html) (per-instance uniforms cannot be textures, so one material per recolour); [godotshaders gradient mapping](https://godotshaders.com/shader/gradient-mapping/).
- Unity: [dyeing hair with a ramp texture](https://discussions.unity.com/t/best-way-to-dye-hair-i-e-apply-a-color-gradient-to-a-grayscale-texture/649715); [LutLight2D](https://github.com/unitycoder/LutLight2D).
- Ren'Py: [matrixcolor](https://www.renpy.org/doc/html/matrixcolor.html) is two colours only; a real ramp needs a custom shader such as [Better Colorize](https://feniksdev.itch.io/better-colorize-for-renpy).
- RPG Maker MV/MZ: the generator greys parts at run time and maps them onto `gradients.png`, with files named like `FG_Glasses_p02_c2_m020.png` ([community tutorial PDF](https://pdfcoffee.com/rpg-maker-mv-character-generator-tutorial-pdf-free.html), [MZ preview](https://www.rpgmakerweb.com/blog/rpg-maker-mz-preview-3-character-generator-plugin-manager-event-plugin-command)). The parts are not stored grey.

## What people complain about

All [source].

| Complaint | Where |
|---|---|
| Testing colour swatches per skin tone, and wiring it into the engine, were the hard parts; needed 5 hand-made skin ramps | [itch.io comment](https://itch.io/post/10791817) |
| Two-colour tint looks flat; midtones lack depth | [Better Colorize page](https://feniksdev.itch.io/better-colorize-for-renpy) |
| Plain tint turns whites into the tint colour; a 3-shade ramp leaked under filtering | [itch.io devlog post](https://itch.io/post/18262) |
| Recolour set up again on every piece of a layered image | [Two and a Half Studios](https://twoandahalfstudios.com/2022/01/renpy-how-to-recoloring-sprites) |
| Combinations multiply: 4 outfits × 4 hairstyles × 6 emotions is 96 images | [Ren'Py docs](https://www.renpy.org/doc/html/layeredimage.html) |
| Picrew: every colour variant recoloured and uploaded separately; bulk upload breaks on file names; 600×600, 750 items, 18 colours | [fan guide](https://bookshelfpassageway.neocities.org/art/projectpicrew) |
| No built-in bulk per-layer export from Krita's command line | [Krita Artists](https://krita-artists.org/t/bulk-export-per-layer/182136) |
| Palette shader skipped half the colours: sampled texel edges, not centres | [Godot forum](https://forum.godotengine.org/t/palette-swap-shader-not-working-correctly/123287) |
| Exact-colour palette swap fails on soft (antialiased) edges | [LPC recolour guide](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator/blob/master/PALETTE_RECOLOR_GUIDE.md) |
| Dark fringe on recoloured sprite edges | [Unity discussions](https://discussions.unity.com/threads/black-borders-around-colorized-sprite.725189/) |
| Ramp texture read as sRGB put the bands in the wrong place | [Unity discussions](https://discussions.unity.com/t/confusion-about-gamma-vs-linear/677429) |
| Parts made for one generator need repositioning and new masks in the next | [RPG Maker blog](https://rpgmakerweb.com/blog/can-we-use-mv-generator-parts-in-mz) |

One quote, from the Picrew guide: "the recoloring and uploading process is huge and tedious".

Not found: a page complaining that gradient maps give muddy skin, or that one grey drawing fails on both dark and light skin. The hand-tuned ramp per tone above suggests it. [judgement]

## Dedicated tools

All [source] unless marked.

| Tool | Draw in it? | Recolour | Gap against Kit Painter |
|---|---|---|---|
| [Picrew](https://picrew.me/en/pr/welcome_creator) | No, upload | One image per colour | No drawing, no ramps, hosted only |
| Meiker.io [unverified] | No, upload a PSD | Colour pickers | Could not be opened |
| [Charat Genesis](https://charat.me/en/genesis/) | No | Player picks colours | Not a kit maker |
| [Universal LPC generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) | No | Palette swap shader, exact colours | Pixel art only |
| RPG Maker MV/MZ generator | No | Grey at run time plus gradient strips | Fixed templates, RPG Maker only |
| [Game Character Hub](https://store.steampowered.com/app/529830) | No freehand | Palette editor | RPG Maker formats |
| [Mannequin](https://ar14.itch.io/mannequin) | No | Not explained | Own templates not yet open |
| [Character Creator 2D](https://mochakingup.itch.io/cc2d) | No | Tint per part | Unity and its own rig |
| [Spine](https://en.esotericsoftware.com/spine-slots.md) | No | Two-colour tint | Tint, not ramps |
| [Better Colorize](https://feniksdev.itch.io/better-colorize-for-renpy) + [Colorize Tool](https://feniksdev.itch.io/colorize-tool-for-renpy) | No | Shader, up to 7 colours, live tuning | Ren'Py only, one colour set at a time |
| [Color Swap for Aseprite](https://carbscode.itch.io/color-swap) | Yes | 16 colours to 15 variants | Baked sheets, no shader, pixel art |
| [Pixelorama](https://github.com/Orama-Interactive/Pixelorama/discussions/993) | Yes | Indexed mode | No ramp preview |

No tool found combines drawing, a live view in several ramps at once, and engine export with a matching shader. Live2D was not checked.

## Stage by stage

Kit Painter column is [code]; drawing-app column is [source]; the mark is [judgement].

| Stage | General drawing app | Kit Painter | Kit Painter is |
|---|---|---|---|
| Set up the file | Build groups per part and decide naming yourself | Pick bust, half or full body; categories, layers and stack order are made for you | Better |
| Proportions | Draw or import your own guide | Face guides (realistic, stylised, anime, chibi, own presets) | Better |
| Paint in grey | Full brush engines, stabilisers, textures, tilt | One round brush: size, soft edge, strength; pen pressure changes size only | **Worse** |
| Know which grey to use | Guess, then check through the map | Named shade swatches per material (line, shadow, base, highlight) | Better |
| Colour it | One gradient map per part, hand-built per colour | Ramp worked out from one picked colour, in OKLab; live while painting | Better |
| Tune the ramp | Edit every stop freely | Stops are fixed formulas; you cannot edit a ramp | **Worse** |
| Check on several skin tones | Clone layers and masks by hand, or toggle one at a time | Tone cards and a Compare grid | Better |
| Draw a second option aligned to the first | Lower another layer's opacity | "Use as guide", start from a copy, all at 0,0 | Better |
| Symmetry | Symmetry tools (Krita, CSP, Procreate) | Mirror | Equal |
| Fix or move a piece | Select, move, scale, rotate, warp, liquify | Lasso moves or copies to another layer, in place; no move, scale or rotate | **Worse** |
| Fill, pick, blend | Fill, eyedropper, smudge, clipping, alpha lock, blend modes | None found; only tattoo ink multiplies | **Worse** |
| Undo | Long history | 20 steps | **Worse** |
| Canvas size | Tens of thousands of pixels | 64 to 2048 a side | **Worse** |
| Bring in existing art | Opens PSD and most formats | One image per layer, fitted and turned grey | **Worse** |
| Name and order the layers | Typed by hand; mistakes break export | Names and stack order come from the kit | Better |
| Try combinations | Toggle layers by hand | Build tab, Random, saved characters | Better |
| Export the parts | Plugin or script in most apps; trimming loses alignment | One zip: full-canvas grey PNGs in folders | Better |
| Into Godot | Write the shader, build ramp textures, avoid texel and edge bugs | Shaders, 256×1 ramps, `kit.json`, notes on alpha border and HDR 2D; ramp sampled at texel centres | Better |
| Into Unity, Ren'Py, RPG Maker, Picrew | Bake variants or write a shader | Nothing: no shader for them, no baked colour PNGs | Equal at best |
| Keep the work safe | Files on disk, any backup tool | Kept in the browser; a kit file only when you export one | **Worse** |
| Animation, poses | Aseprite, Spine, CSP | None | **Worse** |

## Where Kit Painter loses

[code] for the facts, [judgement] for the weight.

1. **Brush.** One round stamp. Pressure changes size only, not opacity. No stabiliser, texture, tilt or smudge.
2. **Editing.** No move, scale, rotate or flip of a selection. No fill. No eyedropper on the canvas.
3. **Ramps are fixed.** The app decides shadows and highlights. An artist who wants a different skin shadow or a hand-tuned deep tone cannot have it. Hair and eye palettes are lists in the code.
4. **Closed.** No PSD or bulk import. Art made elsewhere comes in one layer at a time.
5. **Godot only.** Other engines need baked colour PNGs or their own shader.
6. **Small limits.** 2048 pixels a side, 20 undo steps.
7. **Storage.** Work lives in the browser until exported; clearing site data loses it.
8. **Layers.** Opacity and blending are set by the material, not per layer.
9. **Unproven.** No tests in the repository; one user so far. [judgement]

## Suggestions, ranked

Suggestions only. [judgement]

1. **Bulk import.** A folder of PNGs or a layered file, matched to parts by name. Removes the brush problem: paint in Krita, finish here.
2. **Baked export.** Coloured PNGs per part and colour, with a Ren'Py naming preset. Opens Ren'Py, Picrew and RPG Maker.
3. **Editable ramps and palettes.** Let a tone's or material's stops be adjusted, and the hair and eye lists edited per kit.
4. **Move, scale, rotate and flip the lasso selection; add fill.**
5. **Brush basics.** Stabiliser, pressure to opacity, more undo.
6. **Unity and Ren'Py shaders** beside the Godot ones.
7. **Backup.** Save to a file on disk, or remind to export.

## Sources

Every link is inline above, next to the claim it supports. Pages that could not be opened and are therefore not cited: Adobe help for Gradient Map and Generate Image Assets, Reddit threads, Lemma Soft forum, RPG Maker forum threads, meiker.io.
