# How people make mix-and-match characters

Researched 29 December 2026. Follows [research-kit-painter-vs-drawing-apps.md](research-kit-painter-vs-drawing-apps.md).

1. The usual method is layers: one drawing per part, stacked when the game runs or on upload. Not every combination drawn.
2. Source files people hand over are mostly layered PSD, separate PNGs, or (pixel art) sprite sheets with identical grids.
3. Dress-up makers: Meiker takes a PSD; Picrew takes numbered PNGs, one per item, layer and colour.
4. Engines mostly accept plain PNGs; Unity, Spine and Live2D also work from layered PSD/PSB.
5. Audience is real but not measurable: only rating, star and listing counts were found.

## 1. Paper dolls and dress-up games

- No-code route: Meiker (tagged layered PSD) or Picrew (PNG uploads, layers sorted by hand). Advice from a Meiker-affiliated guide: one item per layer, never flatten ([Doll Divine](https://www.dolldivine.com/how-to-make-a-dress-up-game)).
- One developer's week: drew in Fresco, prepared the PSD in Photoshop, uploaded to Meiker ([post](https://morgangoble.substack.com/p/i-made-a-dress-up-game-in-a-week)).
- Picrew: canvas 600×600 or 540×960, double size advised; PNG; all items of a part the same size ([help](https://support.picrew.me/en/create_imagemaker/create_first_image)).
- A 2025 dollmaker jam (34 entries) listed Mouse PSD, Godot and JavaScript templates, Decker, Flickguy, Ren'Py and RPG Maker MV ([jam](https://itch.io/jam/dollmaker-jam)).
- Flash-era successors: HTML5, Meiker, and emulators for old games ([Doll Divine](https://www.dolldivine.com/what-happened-to-flash-dress-up-sites)).
- Construct: only forum threads found, no full tutorial (unverified).

## 2. RPG and visual novel developers

- Layered parts in engine. A hand-drawn creator (Witchy Life Story) split hair into front, middle and back; used multiply and dodge blending instead of shaders for skin and hair colour ([article](https://www.gamedeveloper.com/art/how-to-make-a-diverse-character-creator)).
- Pixel RPG (Soulbound): every frame hand-drawn per gear piece on one base skeleton, one layer per slot, order changes with direction ([post](https://soulbound.game/?p=2330)).
- One hobby creator found a single hairstyle needed 8 parts and 16 line and mask images, and started automating ([devlog](https://exportvar.itch.io/character-creator/devlog/216579/expressions-and-layer-systems)).
- Buying instead of drawing: VN sprite packs as PSD ([Sutemo](https://sutemo.itch.io/female-character), [Jane Doe](https://pirannnha.itch.io/jane-doe), PSD plus KRA plus separate layers); a [Ren'Py creator template](https://dangerousdonut.itch.io/character-creator-for-renpy) with source art.
- Generators: RPG Maker's and LPC (see earlier report).
- Godot users ask how to port multi-sprite characters; answers point to AnimationPlayer or Skeleton2D ([thread](https://forum.godotengine.org/t/character-design-composed-by-multiple-sprites/134941)).

## 3. Pixel-art generators and kits

- [Mana Seed Character Base](https://seliel-the-shaper.itch.io/character-base): body, clothes, hair and tool sheets (512×512, 64×64 cells) with identical layouts. Colour variants are pre-baked sheets (200+); ramps supplied for making outfits. Engines without layering must merge first.
- [LimeZu Modern Interiors](https://limezu.itch.io/moderninteriors): bundled generator, 16/32/48 px.
- [Universal LPC](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator): 64×64 frames; exports PNG, settings JSON, credits.
- [NPC combinations pack](https://pixelfight.itch.io/npc): sliced PNGs, HTML builder, bulk combine and colour-swap scripts.
- [Schwarnhild](https://schwarnhild.itch.io/customizable-characters-top-down-32x32) and [elfiem](https://elfiem.itch.io/modular-character-customization-pack): modular PNG sheets, colours pre-made.
- Buyers are expected to stack sheets in engine, or flatten them in an image editor.

## 4. Painted and vector kits

- Delivered as PNG or PSD, rarely as true vectors. A "vector" [hero kit](https://hoolami.itch.io/modular-vector-hero) ships PNG only.
- Sutemo: one PSD, hair colours and outfits as hidden layers; commenters export PNGs through Krita.
- [nonemo](https://nonemo.itch.io/character-creation-asset-pack): free vector-tagged parts (45 hair, 28 outfits); formats not stated.
- [Character Creator 2D](https://mochakingup.itch.io/cc2d): tool with Unity package and standalone PNG export.

## 5. Export shapes by community

See the table. Common thread: every part on the same canvas or the same grid, with unique, predictable names.

## 6. Audience

- itch.io lists [1,786 game assets tagged Character Customization](https://itch.io/game-assets/tag-character-customization). This is supply, not buyers.
- Ratings: Modern Interiors 620 (mostly a tileset, so not all for the generator); top item on the [top-rated tag list](https://itch.io/game-assets/top-rated/tag-character-customization) 170; Character Creator 2D 96 (USD 30); Mana Seed base 94; Sutemo 70, with 88 comments.
- GitHub stars: LPC generator 2.3k; [Inochi Creator](https://github.com/Inochi2D/inochi-creator) 1.3k.
- Picrew: "10,000+" image makers, app-store claim from a search snippet (unverified).
- No download counts, sales counts, community member counts or tutorial view counts were obtained.

## Table

| Export target | Exact file shape needed | Source | How many people (if known) |
|---|---|---|---|
| Ren'Py layeredimage | PNGs under `images/`, named `name_group_attribute` (variant goes before attribute), underscores, no spaces; cropping not required | [Ren'Py docs](https://www.renpy.org/doc/html/layeredimage.html) | Unknown |
| Godot | Separate PNG frames, or a sheet cut by rows and columns | [Godot docs](https://docs.godotengine.org/en/stable/tutorials/2d/2d_sprite_animation.html) | Unknown |
| Unity | PSB (PSD works if the importer is switched); unique layer names | [PSD Importer](https://docs.unity3d.com/Packages/com.unity.2d.psdimporter@9.0/manual/index.html), [properties](https://docs.unity3d.com/Packages/com.unity.2d.psdimporter@9.1/manual/PSD-importer-properties.html) | Unknown |
| Unity Sprite Library | Drag PSD/PSB in: layer group becomes Category, layer becomes Label | [Sprite Library](https://docs.unity3d.com/Packages/com.unity.2d.animation@9.1/manual/SLAsset.html) | Unknown |
| RPG Maker MZ walk sheet | 8 characters, each 3 frames × 4 directions; 48 px cells give 576×384; `$` prefix for one character | [MZ help](https://rpgmakerofficial.com/product/MZ_help-en/01_11_01.html) | Unknown |
| RPG Maker MZ faces | 144×144 each, 8 per file (576×288) | same | Unknown |
| RPG Maker MZ side battler | 9×6 grid, standard 576×384 | [MZ help](https://rpgmakerofficial.com/product/MZ_help-en/01_11_02.html) | Unknown |
| GameMaker | `name_stripN.png`, N = frame count; or multiple images | [Strips](https://manual.gamemaker.io/monthly/en/The_Asset_Editors/Sprite_Properties/Sprite_Strips.htm) | Unknown |
| Picrew bulk upload | Folders: part, layer, colour (official diagram also shows an items level); files `1.png`, `2.png` by item number only | [help](https://support.picrew.me/en/?p=1491) | 10,000+ makers (unverified) |
| Meiker | Layered PSD, items tagged in layer names such as `[fixed]` | [Doll Divine](https://www.dolldivine.com/how-to-make-a-dress-up-game) | Unknown |
| Spine | PSD with `[slot]` and `[skin]` tags in layer or group names | [Spine](https://en.esotericsoftware.com/spine-import-psd) | Unknown |
| Live2D | PSD, RGB (not grayscale), 8-bit, sRGB, one merged layer per part, unique names, masks applied | [requirements](https://docs.live2d.com/en/cubism-editor-manual/precautions-for-psd-data/) | Unknown |
| Inochi2D | Not confirmed | [docs](https://docs.inochi2d.com/en/latest/) say nothing on import | 1.3k stars |

## What this means for the tool's exports

My judgement, ranked.

1. **Coloured PNGs, full canvas, one per part and colour**, with a naming template and a Ren'Py preset. Widest reach.
2. **Layered PSD**, grouped by category, unique layer names, optional coloured or grey, RGB 8-bit. One file serves Unity, Live2D, Krita, and with tags Meiker and Spine. Tags should be a preset, tested per target.
3. **Picrew folder preset** at 600×600 or 540×960 (and double size). It removes the slowest manual step.
4. **Godot kit (already exists)**: keep as the live-recolour option.
5. **Assembled character PNG and RPG Maker face sheet** (144×144, 8 up). Needs crop and scale controls.
6. **Sprite sheets and strips**: only if the tool ever gets animation frames. Without them it does not serve walk-cycle pixel kits.

For import: PSD and a folder of PNGs match how packs are delivered.

## Could not verify

- meiker.io refused both pages (HTTP 403). Its tag list, canvas limits and audience are unconfirmed.
- Inochi Creator import formats.
- RPG Maker generator custom-part naming and folders: not in the official pages opened.
- Picrew limits of 750 items and 18 colours come from a [fan guide](https://bookshelfpassageway.neocities.org/art/projectpicrew), not official help.
- Unity 8-bit requirement for PSB.
- Construct tutorials, YouTube tutorials and view counts.
- Reddit, Lemma Soft and RPG Maker forums were not tried this time.
- Page contents were read through a fetch tool that summarises; exact wording was not re-checked by hand.
