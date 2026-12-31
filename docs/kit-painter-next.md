# Kit Painter • Artwork and colour model

30 December 2026 · Branch `kit-painter-next` · Built, not merged to `main`

## What was built (this decides where the older text below differs)

- The format number is 1 and stays 1 while there are no users. No old-kit handling anywhere. The painted images are what must be kept safe.
- There is no Match color. Each feature picks one palette from a searchable list. A palette holds colours, and each colour has its own ramp.
- Two features can wear the same colour by linking them in Build, per character. Features that share a palette start unlinked.
- No palette follows another. Face, nose, lids and lips all use Skin colours, with a full nose or only its shadow painted in it. Lipstick, blush and eye makeup each have a palette of their own. Colour palettes are named "… colours".
- Ramps are linked in the palette window, so a shade moves on all of them together.
- Kit has Features, Palettes and Layer order. "Allow none" is a checkbox on the feature. There are no player-can-change settings.
- A new feature opens Layers, ready to paint.
- Still to check: full exports, and a real iPad with the Pencil.

## Start here in a new chat

Work in the existing checkout on `kit-painter-next`. Leave `main` alone while Sabrina tries the experiment. No second checkout, merge or push. Read this file before other plans. The earlier UI roadmap uses different terminology. Check the current source for implementation facts.

**The brief is to untangle existing functionality and preserve it.** Let someone design a kit from zero, start drawing immediately and add complexity as needed. Avoid adding another panel or preference to solve a problem caused by duplicate controls. The data model should make the simple workflow possible.

Source review, 30 December 2026 — *Review Kit Painter Workflow*, all 72 turns of the shared conversation. The last exchange about matching supersedes earlier dropdown designs. The feature-level control is settled. Examples below distinguish requests from suggested implementations. The share URL is intentionally omitted from the repository.

**Next chat** — Start with the first-use walkthrough below. Map the current controls to their jobs and identify the smallest model changes needed. Review the proposed storage approach before changing files that persist kits. Do not ask Sabrina to reconstruct the conversation or choose the matching model again.

## First-use walkthrough

Sabrina's starting case is a face with hair, eyes, nose and mouth. Create those five features in an empty kit. Draw two hairstyles. Provide four hair colours and four eye colours. The artist should understand what to paint, which choices a player gets and how to preview and export the result.

- Draw grey values once. Show how a lookup table (LUT) turns a shadow, base and highlight into the selected colour's ramp. Let the artist see the result before exposing tuning.
- With all other choices fixed and hair required, expect 2 × 4 × 4 = 32 combinations. If hair can be absent, bald means **no hair equipped**. Never require a blank hairstyle drawing. A shared hair colour may still affect eyebrows or beard.
- Distinguish colours used to preview artwork, a game's allowed choices and the variants to export as coloured images. The conversation raised both fixed swatches and a game that allows arbitrary colours. Keep those uses distinct. It did not mandate three separate lists or a new runtime colour picker in this refactor.
- Repeat with invented names, no starter data and a custom palette. Behaviour comes from kit definitions, including selection rules, allowed absence, multiple items, stack order and matching. A name like Eyebrow must trigger no special logic.

## Agreed product behaviour

- A **feature** is something the creator offers as a choice. Clothing and accessories work the same way as facial features.
- An **option** is one selectable version of that feature. A **part** is a component of the artwork. A **drawing layer** is a drawable surface within a part. Adding one must never implicitly create a player choice, a switch or another independently equipped item. Keep artist construction separate from player customisation. Simple artwork should not require the artist to manage all four levels.
- Start with a name and allow painting immediately. Add options, parts and layers progressively. Palette setup, relationships and advanced configuration can wait. This concerns adding artwork inside a kit. It does not settle new-kit canvas settings.
- A kit has reusable palettes. A palette contains named colours. **Each colour owns its shading ramp.** The same palette can be used anywhere. Matching must work without predefined feature names, sample IDs or special pairs.
- **Match color** is a checkbox on the **feature**. When checked, show **Palette**, a dropdown listing the kit's palettes. The artwork uses that palette's active colour and its ramp. When unchecked, hide the matching dropdown and allow an independent colour choice.
- Experiment on this branch and let Sabrina try the workflow before merging.

### Matching contract

A palette defines available colours. Each named colour has a generated ramp. Each character has its own active choice for a shared palette. Matched features consume that choice equally, even when some of them are absent. They do not point to one another, define another palette, or require a second local colour choice. An unmatched feature chooses independently. Reusing the same available swatches need not synchronise two selections.

| Example kit configuration | Expected behaviour |
| --- | --- |
| Hair, Eyebrows and Beard match Hair colors | Set Auburn once. Remove Hair. Eyebrows and Beard still use Auburn and its ramp. Changing the shared selection still works. |
| Face, Nose, Ears, Body and Lids match Skin colors | Switching skin colour updates all matched artwork. No feature acts as the master. |
| A custom accessory matches Neon | The same dropdown works for any kit palette. No built-in list of relationships. |
| Shirt and Shoes are independent | Choosing a shirt colour leaves shoes alone, even if they use the same swatches. |

Use labels such as Hair colors and Skin colors to distinguish palettes from features. Neon is equally valid. Display **Match color** and, only when checked, **Palette**. Avoid named match commands, a second source palette for a matched feature, and abstract relationship labels like “one colour for the whole character”. Original RGB artwork is a separate painting capability.

### Examples that define the model

| Artist's intent | How it should work |
| --- | --- |
| Hair with separate front and back | Choose Wavy once. Its back can sit behind the face and its front above it. Both can have several paint layers. Adding detail to the front does not create another hairstyle choice. |
| A complex eye | One Eyes option can combine multiple parts. For example, an iris can have a base and detail layer. The artist decides how to divide it. |
| Makeup as a complete look | Paint a cat eye, then add eyeshadow on a fresh layer without touching the liner. Build still offers one complete look. Verify the player choice count stays unchanged. |
| Makeup as mix-and-match | Eyeliner and Eyeshadow are separate features with independent choices. No built-in makeup rule decides this. |
| A custom accessory | An artist can link a scarf to the same palette as hair or choose its colour independently. Renaming Hair to anything else changes nothing. |

The examples illustrate the workflow. They are not required presets.

## Worked example — what the artist draws and the player selects

Read the diagrams as behaviour. They do not prescribe how to nest records in the saved file. Names and counts are example data.

```mermaid
flowchart TD
    H["Feature · Hair"] --> W["Option · Long wavy"]
    H --> B["Option · Buzz cut"]
    W --> F["Part · Front"]
    W --> K["Part · Back"]
    F --> L["Layer · Locks"]
    F --> D["Layer · Flyaways"]
    K --> V["Layer · Volume"]
    B --> C["Part · Cap"]
    C --> T["Layer · Texture"]
```

Build offers two hairstyles. Painting flyaways adds no third hairstyle. With Long wavy equipped, the stack can put Flyaways and Locks above the face and Volume below it. A switch to Buzz cut while painting Flyaways must resolve a valid target such as Texture. Switching back must preserve all three Long wavy drawings.

| What the artist adds | What changes in Layers | What changes in Build |
| --- | --- | --- |
| A shadow layer on the existing nose | Another place to paint | Nothing |
| A second nose option | Another drawing to navigate to | Another nose shape if the player can choose it |
| A back part to a hairstyle | A component that can sit behind the face | Same hairstyle |
| Eyeshadow over cat-eye liner in one look | Two separately editable layers | One makeup choice |
| Separate Eyeliner and Eyeshadow features with two required options each | Two independently editable sets | Four possible combinations |

### How matching works on one character

```mermaid
flowchart TD
    P["Kit palette · Hair colors"] --> A["Auburn · warm ramp"]
    P --> B["Black · cool ramp"]
    C["Character A · Auburn selected"] --> A
    C --> E["Eyebrows · Auburn"]
    C --> D["Beard · Auburn"]
    C --> H["Hair · unequipped"]
    S["Character B · Black selected"] --> B
    S --> F["Eyebrows · Black"]
```

A and B use the same palette definition. Selecting Black for A changes A's brows and beard together. B's selection is untouched. Editing the shared Black ramp now affects both. An unrelated independent colour choice stays independent. The arrows illustrate the result, not a chain of copied values.

| Feature | Match color | Palette field in Kit | Result on character A before the change |
| --- | --- | --- | --- |
| Hair | On | Hair colors | No hair equipped |
| Eyebrows | On | Hair colors | Auburn |
| Beard | On | Hair colors | Auburn |
| Nose | On | Skin colors | Same selected skin colour as Face |
| Face | On | Skin colors | Same selected skin colour as Nose |
| Shirt | Off | Hidden | Independently selected blue |
| Shoes | Off | Hidden | Independently selected brown |

## Screen sketches

Illustrative layouts for the existing screens. The conditional matching fields are settled. The precise placement, typography and icons can change. Keep the simple case small.

### Kit · editing one feature

| Eyebrows | Shirt |
| --- | --- |
| ☑ Match color | ☐ Match color |
| Palette　**Hair colors ▾** | |

These are alternative states of the same form. There is no empty disabled dropdown on Shirt. On Eyebrows the menu lists every kit palette, including custom ones. Choosing a palette here sets the link. Picking Auburn for a particular character happens in Build.

### Layers and Build · same character, different jobs

| Layers · painting Long wavy | Build · dressing the character |
| --- | --- |
| **Hair　Long wavy ▾　Front** | **Hair** |
| Isolated preview of Flyaways　⌃ | Long wavy ✓　Buzz cut　None |
| Levels　Import　Export | **Hair colors** |
| **Front**　＋ Layer | Brown　Black　Auburn ✓　Blonde |
| ◉ Flyaways　*painting here* | **Eyebrows** |
| ◉ Locks | Soft ✓　Arched |
| **Back**　Volume | Uses Hair colors · Auburn |
| **On canvas** | **Shirt** |
| Face　Oval ▾　　Hat　Beret ▾ | Linen ✓　Tee |
| Eyes　Almond ▾ | Blue ✓　Green |

Here Hair allows absence. None unequips it. The Layers column shows a compact navigation shortcut, while Build contains the choices. Changing Beret to Cap must leave the brush on Flyaways. The table shows two tabs side by side for comparison, not a proposed split screen.

### Palette and shading · start with a colour

| Hair colors | Selected colour · Auburn |
| --- | --- |
| Brown | **Shadow　→　Base　→　Highlight** |
| Black | Deep burgundy　→　Auburn　→　Copper |
| **Auburn ✓** | Preview the same artwork at each change |
| Blonde | ▸ Fine-tune shading |
| ＋ Add color | |

The default ramp appears as soon as the colour is picked. The three samples illustrate the progression, without fixing the number of stops. On a grey layer, painting the base value in Grey or Colour mode writes the same value. Switching to Black changes how that value looks. No repainting, no second palette and no mandatory tuning.

## Workflow and controls

The previous chat reported that Kit, Layers and Build, the isolated preview, compact switching, the responsive brush ramp and dismiss-only × buttons were already worked on. Check actual behaviour before rebuilding anything. The user still found the controls crowded and their interactions unclear. This is a review checklist, not a request to add every suggested control.

| Area | Job | What to keep separate |
| --- | --- | --- |
| Kit | Define features, options, folders, palette contents, matching and what players may choose. Configure optional items, multi-select and strength controls here. | Drawing a new nose should never require a questionnaire about game rules. |
| Layers | Select what to paint. Top shows a collapsible isolated preview of the active artwork with Levels, Import and Export. Then show its drawing layers. Below, show only equipped items for context and quick navigation. | Build owns the full wardrobe. No duplicate gallery or game configuration in layer settings. |
| Build | Choose what the character wears and its colours. Respect player restrictions in Player view. | Changing the character should preserve the current drawing target whenever it still exists. |
| Canvas | Inspect the work in context or isolation, in colour or grey. | Previewing should not rewrite equipment, manual visibility, stack order or artwork. |
| Shading | Inspect and fine-tune how grey values map to colour. | Palette management, matching, random character generation and layer compositing have other homes. |

**Navigation checks.** Make the active option name, e.g. Long wavy, a compact dropdown for related options. Switching hair while painting a hat must leave the hat active. Switching the artwork being painted should retain a compatible layer or pick a valid visible layer when the old one is absent. Never paint into the old option accidentally. Test with custom features.

**Reduce duplication.** Keep one obvious home for each action. Avoid repeated Iris labels, unlabeled layer and palette fields, duplicate menus and menu entries already next to the preview. Keep add, rename and delete layer actions close to the layers. Use × for simple dismissal with a generous touch target. Preserve explicit confirmation for consequential actions.

### Ramp and shading checks

- Pick a colour and generate its full ramp with useful defaults. Fine-tune only if the result looks wrong. The artist should never need to set up stops before drawing.
- For grey-based painting the left brush ramp follows the displayed mode. Grey shows values, colour shows the active colour's ramp. Switching views or colours preserves the same underlying paint value. Check original-colour layers separately.
- Suggested palette flow — open a named palette, browse or add colours, select a colour to see its ramp, expand fine-tuning only on demand. A contextual shading shortcut should already know the selected artwork and colour.
- Preserve close-up, grey and colour gradients, named stops, batch and individual adjustments, value, saturation, temperature, history and undo. Keep blend and opacity accessible with layer properties. Avoid exposing every control at once.
- Compare colour variants on the same visible artwork and character. An iris preview with closed eyes cannot show the edit. Use the actual selection and avoid hardcoded eye rules.

### Visibility and order

Sabrina asked for the item alone, the item with the character, and the coloured item against a grey character or a base. The following names and layout were suggestions. The important part is that the controls do not fight each other.

| Proposed preview | Active artwork | Context |
| --- | --- | --- |
| Character | Colour | Visible equipped items in colour |
| Focus | Colour | Visible context in grey |
| Base | Colour | Only pinned base items |
| Isolate | Colour | No other items, even pinned ones |

A separate grey view can show values for everything currently visible. Eye icons record manual visibility. Preview temporarily filters that state. Hide a hat, isolate hair, return to Character and check the hat stays hidden. Distinguish a hidden layer from one temporarily excluded by preview. Keep creation actions separate from preview controls.

The compact equipped list cannot represent true paint order when hair wraps around a face. Use it for navigation and visibility. Reordering that list should never silently move a whole group of layers. Offer one clear place to edit the actual stack, where front hair and back hair can move independently. A Parts / Stack switch was proposed. Replacing the existing order window is still a design choice.

## Engineering decisions still open

The artist-facing hierarchy is Feature → Option → Part → Drawing layer. The following are implementation questions. Prototype with examples before asking for further product decisions.

1. **Storage of shared parts.** Wavy can use Front and Back while Buzz Cut needs only one. Compare reusable part and layer definitions with per-option membership against separate option trees. Prefer the smallest design that preserves independent artwork, stable ordering and option-specific layers. Test both against the current stack.
2. **Exceptions below a feature.** Matching belongs on the feature. Test how existing multi-colour parts such as eye white, iris and pupil retain distinct paint behaviour. A red ribbon on matched hair is another test case. No general override UI at every level was agreed. Preserve existing independent and RGB layers without creating a second required palette for a matched feature.

**Proposed creation defaults.** Give the canvas a default size, ask only for a feature name, auto-name new options, parts and layers, and allow renaming later. Test Nose → draw → add layer → draw → add option → draw → match Skin colors. No mandatory configuration between strokes.

Also verify the proposed interaction defaults during the prototype. Turning matching off restores the previous independent choice if available, otherwise starts from the visible colour and ramp. A new kit with no palette must still allow drawing. Offer palette creation when the artist asks to match. Never silently link to the first palette. If a palette is in use, show its dependants before removal and require a replacement or explicit unlinking.

## Current implementation and why it matters

Checked against the source on this branch when writing the handoff.

| Location | Current behaviour | Consequence |
| --- | --- | --- |
| `src/kit.ts` | Format 10. Today's `Part` holds options and layers as siblings. `Layer.only` restricts membership. `Character.picks` selects by current part ID. | Today's Part corresponds most closely to the proposed Feature. Renaming it alone would leave the new component level missing. Preserve optional and multi-select choices. |
| `src/kit.ts`, `src/store.ts` | Global `Doc.stack` orders layers. `pictureKey` combines option and layer IDs. Levels and imports refer to drawings. | Keep drawing IDs stable when grouping or renaming. Never flatten front and back into one contiguous stack block. |
| `src/paint/ramp.ts` | A Tone has ID, name and colour. A Palette owns shades and base, with global and per-colour tuning. | Per-colour tuning currently sits on a shared ramp definition. Verify two colours can have different stop counts, positions and bases without changing each other. |
| `src/lists.ts` | `axisOf` uses palette or layer ID according to `each`. `follows` can share a list while retaining different shading and permitting a different selection. | Sharing a list does not guarantee matching. A matched consumer must resolve the same active colour **and** ramp. |
| `src/kit.ts`, `src/lists.ts` | `keep` supports original-colour pixels. Masks, clipping, snapping and blends also affect rendering. | Independent colour selection and painting original RGB pixels are separate behaviours. Preserve both. |

## Proposed implementation contract

These are design recommendations. Keep the existing working behaviour where possible.

- **Kit definitions** store features, options, parts, layers, palettes and global stack order by stable IDs. A feature groups selectable options. A part groups drawable layers. Resolve the visible tree for an option in one place. Keep folder organisation independent from rendering order.
- **Name-only creation** creates the minimum valid option, part and paintable layer internally, selects the drawing and opens Layers with the canvas ready to paint. Hide unnecessary single-item scaffolding. Adding another layer or option must preserve the first drawing and its position.
- **Colour definitions** store a named colour's ID, base colour and ramp with its stops and base reference. A template can seed a new ramp. Editing one ramp cannot mutate another by shared reference. Preserve blend, opacity and levels as separate rendering concerns.
- **Character state** stores option picks, active colour IDs by palette and independent choices by stable owner ID. Keep character-specific values out of the kit's shared palette definitions. Two characters can wear different colours from the same palette.
- **Matching** references a palette ID directly. Resolve the current character's choice to one colour and ramp. Avoid copying values on every edit or chaining feature references. No dependency on whether another feature is equipped. Distinguish sharing the selected colour from merely offering the same swatches.
- **Rendering** uses one resolver for the canvas, Build, thumbnails, test characters and exports. Keep masks, RGB artwork and grey-to-ramp mapping explicit. Compare equivalent source greys before applying local effects when testing ramp identity.

### A concrete colour test

Create a palette called Orchard with Plum and Pear. Give Plum three stops and Pear five. Match two unrelated custom features to Orchard. Leave a third independent. Select Plum for character A and Pear for B. Switch A to Pear. Both matches on A now use all five Pear stops. B's selection and the independent feature remain unchanged. Edit a Pear stop. Both characters using Pear see the edit. Plum stays intact. Rename and reorder the palette. Save, reopen and repeat.

## Work in small, testable steps

1. **Record decisions and baseline.** Inventory duplicate controls and record the proposed storage choices and their tradeoffs. Run `npx tsc --noEmit` and `npm test`. Record existing failures separately. Add small synthetic fixtures with arbitrary names and no starter data. Use `test/*.mjs`.
2. **Prototype the model in memory.** Test name-only creation, option membership, stack ordering, stable picture keys and the Orchard example. Exercise a feature with multiple equipped options. Check saved and test characters as well as the current one. Avoid changing the file reader while comparing designs.
3. **Define the file contract.** Update `docs/kit-format.md` alongside the reader, writer and validation. If incompatible, use a new format number. The project does not require old-kit conversion. Reject incompatible input clearly and preserve browser kits. Test round trips with pictures, clips, levels, switches and imports. Plan how the starter opens without repainting or overwriting its art.
4. **Connect authoring.** Inspect `NewPart.tsx`, `KitPanel.tsx`, `App.tsx`, `PartSettings.tsx` and `LayerOrder.tsx`. Create by name, draw, then expand the structure. Keep the active drawing separate from the equipped character. Verify undo and redo across structural edits.
5. **Connect colour controls.** Inspect `Materials.tsx`, `RampStrip.tsx`, `BuilderPanel.tsx`, `lists.ts` and `paint/ramp.ts`. Put labels in `src/copy.ts`. Test matching on and off, missing palettes, rename, delete, duplication and independent choices. Check that Random respects shared choices.
6. **Verify the complete workflow.** Run type checks, tests and build. At `http://localhost:5199` start from zero, paint a simple feature, add a second option, split front and back, try both makeup arrangements and run the Orchard test. Compare previews, saved characters, reopened files and supported exports. Record any unsupported export behaviour. Mark real iPad and Pencil checks pending until actually tried.
7. **Pause for hands-on review.** Give Sabrina a short walkthrough of what to try and any limits. Keep the experiment on this branch until she chooses what to merge.

## Continuity log

Update this section after each decision or working milestone. Record the decision, changed files, checks run, unresolved risks and exact next action. Keep rejected alternatives out of the agreed requirements.

- **2026-12-30** — Handoff written. No application changes made for this plan. No schema choice has been approved. The initial handoff left matching open. The audit below supersedes that question.

- **2026-12-30 · Transcript audit** — Confirmed feature-level matching and palette-owned shared selection. Restored the first-use case, absence of hair, colour and export intent, UI responsibilities, preview conflicts and acceptance checks. Next action is the first-use walkthrough and control inventory, followed by a minimal in-memory model proposal. No app changes in this audit.


- **2026-12-30 · Handoff check** — Added the hairstyle and matching diagrams, layer versus option examples and screen sketches. Corrected the stale Draw tab reference. These illustrations clarify behaviour without approving a storage schema. The next step remains the walkthrough and inventory.

### First response in a fresh chat

Read this document in full and check the current branch. Before editing application code, use the actual source to identify what already works, what needs changing and the smallest safe first test. Demonstrate understanding by explaining the bald character with Auburn brows, the two makeup arrangements and the hat change while painting Flyaways. Give a recommendation on the two engineering questions above. Keep this brief. Ask only about a concrete unresolved product tradeoff if it affects the next step. Do not start a file-format rewrite on the strength of a diagram.


- **2026-12-30 · First prototype** — Agreed on a blank part with one automatically named layer for each new option, global ordering in Kit, and fixed-colour detail layers. Format 11 starts fresh. The sample retains the original pictures. Shared definitions use option membership and component IDs. Updated the kit, palette and rendering models, authoring and Build controls, sample, format notes and tests. The project test command now targets the root test directory. Type checks, all 14 project test files and production build passed. Chromium confirmed creation, painting, option switching, interleaved order and reload with Orchard. Next action is Sabrina’s hands-on review at localhost:5199. Full export checks and real iPad and Pencil checks remain pending.
