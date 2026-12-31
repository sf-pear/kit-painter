# The UI plan

Written 2026-12-30 for Sabrina to read and say yes to. One plan for making the app's interface better, in the order to build it. It takes in what was said in the other Kit Painter chats that day, so those chats are not needed once this is agreed. Built so far, on `main`: phase 3 steps 1 and 2, and Draw and Build as tabs. Nothing else here is built.


**Add, edit, the rest.** One control each, everywhere:
- Add: a `+` at the end of the heading of the list it adds to (`src/AddButton.tsx`). More than one kind of thing to add: the same `+` opens a menu.
- Edit: the pencil.
- Everything else that can be done to a thing: its "…" menu.

**Mouse, keys and touch.** Every action has a button to tap. Right-click, keys and gestures are only quicker ways to it, as Apple asks of context menus and gestures.
- **Menus**: `MoreButton` (`src/MoreButton.tsx`) is the "…", and it alone hears the right-click on its thing. A right-click menu without a "…" can't be made. In a list where one is picked (colours), the "…" is for that one.
- **Keys**: all in `KEYS` (`src/keys.ts`), each with the name of its button, which shows the key in its tooltip (`tip`). The canvas has a right-click menu and no "…": each of its rows has a key, so a button too.
- **Names**: a button with only an icon has a `title`. A mouse rests on it to read it, a finger or a pen holds it (`src/holdname.ts`); letting go then doesn't press it.
- **Dragging** is by pointer (`src/reorder.ts`), never the browser's own drag. Nothing shows only on hover, or needs a double-click, a wheel or a held key (the wheel zooms, as two fingers and the zoom bar do).
- `test/touch.test.mjs` fails when one of these is broken.

**Undo and redo** work the same everywhere. Every change to the kit goes through `change` in `src/App.tsx`, with a name for History (`src/stepping.ts`, `src/paint/steps.ts`); nothing else sets the kit but `put`, for what is no step: what is picked, the guide on or off, a kit opened.
- One drag, or one visit to a text box, is one step.
- Kit and Draw share one undo. It goes to the place the change was made and shows it. Build has its own, for the character being made; Finish is one step in the kit (decided by the owner, 2026-12-31).
- A deleted drawing stays until undo can't bring it back.
- Not undone: another canvas size, more than 40 drawings replaced at once (both start undo again), and what is not in the kit: whole kits, layouts, your own guides, the traced picture.

**Back and forward** (`src/places.ts`; agreed by the owner, 2026-12-31): straight arrows at the start of the top bar, plain like the rest of it, and Alt with ← or →. Undo changes the kit; back only changes what is looked at.
- A place is an option in Draw, a feature's page or a kept character in Kit, and Build as a whole (it has its own steps). Another layer, or a window, is no new place.
- Draw comes back as it was left: layer, zoom, tool, colour, mirror, grey or colour, and what shows. In Kit the feature or character is back.
- As in a browser, going somewhere new leaves nothing to go forward to. What was deleted is passed over. Another kit, or a reload, starts again; the last 100 are kept.
- The app sees that the place changed (one effect in `src/App.tsx`), so a new way to go somewhere needs nothing added.

**Menus in "On the canvas"** (`src/menus.ts`; agreed by the owner, 2026-12-31): what shows, what can be added, the thing itself, Delete. What has a button on the same line (eye, target, a category's pin) is not in the menu. What sets the kit up is in Kit: Move to category, a layer's Allow none.
- **Pin** (was "Keep showing"): stays when something else is shown with Show only. On a category it is the pin on its line.
- "Also show" is gone, with the `with` field: after Show only, the eyes bring back whatever is wanted.

**Fingers on the canvas** (`src/touches.ts`): two move and zoom, a tap with two is undo and with three is redo. A finger paints only once it has moved a little or lifted, as a second one may follow. 100% is the whole picture, fitted. Behind the drawing are checkers, dark or light, kept in the browser.

**Icons** are Phosphor's, duotone, all in `src/icons.tsx`. One made only of lines is bold, as it has nothing to fill.

## The layout (Sabrina, 2026-12-31: "go ahead with this layout"). Built, not committed

Where this file says otherwise about tabs and panels, this decides.

- **Three places**, at the top: **Kit** says what the character builder has, **Draw** paints it, **Build** tries it like a player. What is picked stays picked in all three.
- **The top bar** (Sabrina: the first one was "very weird"): names with slashes on the left, the three places as a switch in the middle that never moves, quiet buttons on the right. Canvas size and the credit are in the kit's menu. On an upright iPad the names have a row of their own.
- **Breadcrumbs** (Draw only): the kit, the feature, its option. Each is a list to go somewhere else or make a new one (`src/Crumbs.tsx`).
- **Kit** (`src/KitPanel.tsx`): features by category, the character (a tap goes to the feature), and everything about the feature picked. Also the list of palettes and the layer order, which is only here.
- **One order.** Kit lists categories and features in the order Build has them (`buildOrder`, then `parts`). Both are dragged there. A new category goes last; a feature is added with the + beside its category, last in it, on the palette most of that category uses. What is in front of what is the layer order, and is separate.
- **Draw** (`src/Sidebar.tsx`, `src/layouts.ts`): the tools in a column, a side on the left and one on the right, each put away with a button. Panels fold, are dragged to any place on either side, and are kept as named layouts in the browser. "Painting" and "Colours" come with the app.
- **The palette window** opens from anywhere, on what it was opened from, with that drawing's levels. Its pictures always have that thing on, in full, without what covers it if that may be left off (`seenOn` in `src/people.ts`).
- **Palettes** nothing uses are taken out with "Remove unused" in Kit's list. Sharing a palette is sharing its colour: a feature given one takes the colour of those that have it, with nothing to set (Sabrina, 2026-12-31). For another colour, another palette.
- **Build**: what fades (lipstick) has its on/off, colours and opacity together.
- Words: category, Allow none, Allow multiple, Opacity.

- **Kit** (`src/KitPanel.tsx`) is for setting a kit up. Features by category are a list on the left; the one picked fills the middle: its options as cards, drawn or still to draw, each with a name and a description, then its palette and what Build allows. A pane each for the palettes (what nothing uses is last), the kept characters (exported as presets) and the layer order. A character picked opens in the middle. Nothing in Kit dresses a character. Categories are folders, as in Draw: they fold, and are dragged with what is in them. On top there is only the kit's name; the breadcrumbs are Draw's. A name is plain words until it is tapped (`src/NameEdit.tsx`).
- **New kit** (`src/NewKit.tsx`, `src/NewKitSteps.tsx`): two steps. The canvas and the features wanted, ticked or added, in categories; then the palettes with those features beside them, ticked for the palette picked. It opens in Kit with everything to draw (`plannedKit` in `src/kit.ts`). What is offered is `OFFERED` there.
- **Build** (`src/BuildGame.tsx`): a start (default, random, a kept character), then one category at a time, all its features on one page; Finish keeps the character in Kit. It has a character of its own: nothing in Build shows in Draw.
- **Lashes** are drawn on the character's own eyes; a stroke is carried back to the eye shape they were painted on (`carriedFrom` in `src/paint/snap.ts`).
- Panels in Draw go left, right or at the bottom, and each can be hidden.
- **A feature's page in Kit** (Sabrina, 2026-12-31), as Picrew's maker does it: what is the same for every option is set once, at the top.
  - Under the name: Allow none (not where several can be worn: none can then too), Allow multiple, and Opacity where it has one layer.
  - **Layers**: one row each, with its palette dropdown, Intersect, Subtract, Allow none and Opacity. No pencil: a palette is edited from Palettes. The "…" has Use as mask, Layer settings and Delete. The + adds a layer to every option, new ones too (`withBlankOption`). Draw's + adds to that option only.
  - **Options**: a card each, with a small box per layer; a dashed one is still to draw. A tap paints it.
- **The palette dropdown** (`src/PaletteDropdown.tsx`): Own colours (shown as painted), then the palettes. A new one is added in Palettes. Layers of a feature on one palette share its colour (`withPaletteOn`).
- **Masks**: a mask is a layer that doesn't show, others use its shape. Any layer becomes one with Use as mask in its "…", as in Figma, and a layer again the same way (`withMask`); it is tucked under its feature's main layer with a line, as it is made to go with it (the cutout with the lids), a mask icon before its name. Another layer uses it from its row in Kit, with a button each for Intersect and Subtract that opens the list of layers (`src/CutButtons.tsx`), never in Draw: how a layer behaves is set in Kit, Draw is where it is painted (Sabrina, 2026-12-31). It holds for every option. Any mask or layer can be picked. Body tattoos intersect the body. Follow (lashes) is in the layer's settings: it moves paint, it isn't a mask.
- **Fixed names**: a window or a menu row says what it is (Layer settings, New option), never with the name of the thing in it. "Delete …?" questions do say the name.
- Characters (the ones kept, exported with the kit) are under Features, not under Palettes.
- The Palettes list has names and colours only, not the features that use them.
- The sample kit's art is hers to fix, not ours.
- Before she starts repainting, everything that changes the kit format is finished: steps 3 to 6 of phase 3, above all shades and layers inside an item. She is told when it is safe to start.
- No converting of older kits (Sabrina, 2026-12-30: "I do not need that at all right now"). What changes the format is built before she paints anything she wants to keep.
- Once her export is the default, `scripts/make-sample.mjs` does not overwrite it.
- When choosing what is next, what makes drawing better comes first: brush feel, the iPad, the colour picker, layers inside an item.

Fixed after the merge (4cf90f3): test characters, and palettes that follow another, keep their colours when a palette's settings change or it is deleted.

## Select, Transform and the tools (Sabrina, 2026-12-31: "Yes, start"). Built, on a branch, tried in the app with mouse and touch events

- **The tools, in groups:** Pick, Select, Transform | Brush, Eraser, Smudge, Liquify | Dodge, Burn | Eyedropper. All in view: none is hidden under another. Hand moves the view and is in the zoom bar.
- **Tool options** (it was Brush) shows the options of the tool in hand, under the tool's name. Size, Soft edge and Flow are only for the tools with a brush.
- **Symmetry** (it was Mirror) is a guide, with the face guide and the trace. It is off at first, then stays as it was left, in the browser. Nothing turns it on by itself.
- **Select:** Lasso, Rectangle, Magic wand; New, Add, Remove; Invert, Deselect; Copy, Paste, Flip, Copy to other side, Move to…, Clear. A drag from inside what is selected moves it.
- **Transform:** Box (corners keep the proportions, sides stretch, the handle above turns) and Warp (4 by 4 points). Without a selection it takes the whole layer. The drawing changes only at Done, in one step; another tool or layer is Done too. Undo meanwhile goes back through what was done to the piece. Cancel leaves everything as it was.
- **Snapping** is on, with a tick to turn it off: a piece catches on the edges and middle of other paint on its layer, on where it was, and at the same distance from the middle line as what is opposite.
- With Symmetry on, what is done to one side is done to the other. What crosses the line is one thing.
- **Painting stays inside what is selected**; outside it is striped.
- **The code:** `src/edit/` has the sums and imports nothing of the app (`test/edit.test.mjs` checks it), so it can become a package of its own, shared with Pixel Forge. `src/paint/placing.ts` says where a layer is that isn't shown where it is kept (lashes, layers widened with the build). `src/useSelecting.tsx` is the tools, `src/ToolOptions.tsx` their panel.

## The workflow comes first (Sabrina, 2026-12-30, after an outside review)

Proposed, not agreed yet. Nothing here is built. This goes ahead of every phase below.

The review's point: the app knows how a kit is put together, but does not help you plan one. Sabrina's answer: the main way in is starting from zero. The sample kit still opens for a new user, but as a "what can the app do", not as where people start. The second way in is a kit someone bought, to change and add to. Both must be crystal clear.

**What a kit is made of, in the words the screen will use**

- **A part** is something chosen by itself: Face, Hair, Eyes. (The code and the rest of this file say "slot".)
- **An option** is one drawing of a part: Short hair, Long hair.
- **A layer** is a piece of a part that is painted and coloured by itself: the white, the iris and the pupil of an eye. Every option of the part has the same layers.
- **A layer's colours** are the colours it can have: its palette. Or it keeps the colours it was painted in.
- **A switch** is a layer the player can turn on and off: untidy hairs on an eyebrow. Every eyebrow has it. New: not in the kit format yet.
- **Player can change**: for a part, which option; for a layer, its colour. Off means the game always shows the same. New: not in the kit format yet.

Two rules decide how to split a thing:

1. Coloured by itself: make it a layer.
2. Chosen by itself: make it a part.

So an eye can be one part with one layer (painted whole), one part with three layers (white, iris and pupil, each with its colours), or three parts (when the pupil's shape is picked apart from the iris). Veins on the eyeball that change colour are one more layer. A layer can be moved out into a part of its own, and back, without drawing again.

**From zero**

1. New kit: a name, a canvas size, and a short list to tick: Face, Hair, Eyes, Nose, Mouth, Eyebrows, Ears. No more. Parts are added later at any time.
2. Each ticked part starts simple: one layer where that is enough, the usual few where it is not (Eyes: white, iris, pupil; Hair: back, front). Only the palettes that are used are made.
3. The kit opens on the **Kit** tab.

**The Kit tab** (a third tab, beside Draw and Build)

One list of the kit's parts, in their folders. For each part:

- its options, each marked drawn or not drawn, and a way to add one;
- its layers, each with its colours as dots, and a way to add, rename, remove, or move one out into its own part;
- what the player can change;
- the pencil, which goes to Draw on that part.

Under the list: how many drawings are done of how many, and how many different characters the player can make.

Folders are made, renamed and ordered here. So are palettes: the palette menu at the end of each layer row in Draw goes.

**Build** gets a switch: Everything (as now, for the artist) or Player (only what the player can change).

**A kit someone bought**: Open kit file, and it opens on the Kit tab. Adding an option, a colour, a layer or a part is the same as from zero. Nothing more is needed for this.

**The order**

1. New kit made small, and the Kit tab showing what a kit has, with add, rename and remove for parts, options, folders and layers' palettes. No change to the kit format.
   **Done, on `main` (2026-12-30):** New kit ticks Face, Hair, Eyes, Nose, Mouth, Eyebrows, Ears (`SIMPLE_PARTS` in `src/kit.ts`) and has only the palettes they use; it opens on Kit. The Kit tab (`src/KitPanel.tsx`) lists folders and parts in Build's order: options with a dot for drawn or not, layers with their palette, shades button and colours. The palette menu left Draw's layer rows. Not built yet: moving a layer out into its own part, and the count of characters (it comes with step 2).
   **Redone after Sabrina's feedback (2026-12-30):** parts are one line each with a small picture, one open at a time. Open, a part has Options (one not drawn says "Not drawn"; no dots), Layers and colours, and "In the game, the player can": Change the hairstyle, Change the Hair colour, Have none, as buttons that are pressed when allowed. A layer the player can turn off is set in that layer's menu ("Can be off in the game").
2. "Player can change" and switches, with Build's Player view and the two counts. Changes the kit format.
   **Done, on `main` (2026-12-30):** `player: false` on a part (its option) and on a palette (its colour), `optional` on a layer (a switch), `off` on a character. Set with ticks in the Kit tab, which also says how many characters a player can make. Build has Everything / Player and a button per switch. The format number stays 10: absent means what it meant. In a new kit the eye white and the pupil start as not the player's. Not done: switches and Player view in the PNG, Ren'Py, Picrew and PSD exports (the Godot file has them).
3. Layers that differ per option, and "keeps its colours" with the real colour brush (phase 3, steps 4 and 5 below). Changes the kit format. After this Sabrina can paint what she wants to keep.
   **Done, on `main` (2026-12-30):** a layer can say `only` which options have it; made in Draw with the layers button under the options ("New layer, only on Coat"), and listed only where it exists. In the Kit tab a layer's palette menu has "None, keeps its colours". On such a layer the brush paints in a colour picked on the left, and the eyedropper picks a colour from it. The format number stays 10. Not done: dodge, burn and liquify in colour; reordering layers inside one option apart from Layer order.
4. Then what makes drawing better, as she finds it while painting: the colour picker, brush feel, the iPad.
   **Also done, on `main` (2026-12-30), from her feedback:**
   - The picker's three sliders have their names beside them.
   - Version and date in the kit menu, with "Check for updates" and "Save and update" (`src/version.ts`, `version.json` written at build). It never reloads by itself.
   - Test characters have a lock ("Don't change"), not a pin. The pin now only means "keep showing".
   - A slot can be kept showing by itself: `keep` on a slot, in `docs/kit-format.md`. ("Also show", which came with it, is gone.)
   - Docs: the prototype migration plan is deleted, `docs/plan.md` is trimmed to what is not built, research is in `docs/research/`, and there is a `CLAUDE.md`.
   **The colour picker is done, on `main` (2026-12-30):** the classic kind (her word, after trying a field with only a hue bar): one field to tap or drag in, then hue, saturation and brightness as three sliders that move with it, the colour before beside the new one (tap to go back), and the code (`src/ColourDot.tsx`). It works with a finger and the Pencil, and is also what picks the colour painted with on a layer that keeps its colours. Brush feel and the iPad wait for what Sabrina finds on the real iPad.

Put off until after that: the rest of the Palettes window (it works after its step 2), phases 1 and 2 (shared parts), 4 (names), 6 (panels), 8 and 9. From the review, also later: choosing which colours to export and showing how many files come out; any colour at all in the game.

Not taken from the review: three separate lists of colours (to try, for the player, to export). One list per palette, and what the player may pick from it.

## What this is for

The app can now do nearly everything needed to build characters. What is wrong is how it is put together on screen:

- Things look and behave differently from place to place, because each screen styles its own buttons, rows and sliders.
- Parts of the screen have no name, or a name that doesn't fit.
- The Materials window is confusing.
- The iPad still has rough spots.

Not a redesign. Keep what the app has and what is liked, and tune it:

- Liked, and stays: the big preview of what is being drawn, in grey and in the real colours; the drawing showing on every test character at once; one menu at the top to get to any slot in one tap; folders with a pin.
- Rules that hold all through: short plain words; rules that make sense, nothing special-cased in code; no old kits until Sabrina starts repainting (see the goal); art is never drawn by code; show it in the running app before going on.

## What the code is like today (measured, 2026-12-30)

- `src/App.tsx` is one function of 1,860 lines. Draw's left panel, the canvas, the right panel, Build and the top bar are all inside it.
- `src/styles.css` is 595 lines with 166 class names, 54 different colours and 10 text sizes, all written by hand, none named.
- 161 buttons across 27 screen files. The icon button is given three different sizes in three places.
- 51 controls are 20 to 39 px high. A finger needs about 44.
- 82 things explain themselves only by a tooltip, which a finger or a Pencil never sees.
- Three places use the browser's own drag, which does not work by touch.
- There is no folder of shared parts.

## Whose parts: Pixel Forge's (decided 2026-12-30)

Pixel Forge already has a set of shared parts in `src/components/ui/`, about 45 of them: button, tool button, toggle, toggle group, slider, select, switch, checkbox, input, window, dialog, confirm dialog, popover, context menu, dropdown menu, collapsible, tooltip, picture tile, swatch, colour picker, link list. It has one place that says how a press feels on touch (`press.ts`), with a test that fails if a screen makes its own. It is built on Tailwind and Radix.

Sabrina: "we should absolutely borrow code from Pixel Forge", its icons and fonts too. In her words, it is a base, it doesn't need to match completely yet, and the point is not to rewrite code that exists, not to merge the two apps.

So:
- The parts Kit Painter needs are copied into `src/ui/`, with Tailwind and Radix, the same icons and the same fonts.
- What Pixel Forge doesn't have is built here in the same style: this is a different editor, with its own things (shade boxes, the ramp, panels, the History list).
- Kit Painter keeps its own look where it wants one. Nothing is done only to make a later merge easier.

Not checked yet: how much of Pixel Forge's parts depend on things only Pixel Forge has. The first task of phase 1 is to find that out.

## The order

Each phase ends with something to look at in the running app, on the computer and on the iPad. Each numbered step is one commit, with `npm test` and `tsc --noEmit` clean. Nothing is pushed unless asked.

### Phase 1. Parts

1. **Bring the parts in.** Tailwind and Radix set up; Pixel Forge's parts copied to `src/ui/`; the colours, text sizes and control heights named once (about a dozen colours and four text sizes in place of 54 and 10). The app's own look is kept where it differs on purpose (dark, the purple-grey canvas).
2. **A Components page**, at an address only used while developing: every part, in every state, at mouse size and at finger size. This is where a part is judged and changed.
3. **Touch rules live in the parts**, not in screens:
   - 44 px to press on a touch screen, whatever it looks like; the same part can be smaller with a mouse.
   - A pressed look on everything pressable; nothing that only shows on hover.
   - Anything dragged uses pointer events and works with a finger and the Pencil; no browser drag.
   - A word or a long-press label for every icon, since tooltips don't show on touch.
4. **The parts the app needs that Pixel Forge doesn't have**: Panel (title, fold, menu), slider row (label, slider, number), list row (eye, picture, name, actions), folder row, shade box, History list, pill switch, window with a heading and a Save / Cancel footer.

Look at: the Components page. Sabrina says yes to the parts before any screen uses them.

### Phase 2. Screens moved onto the parts

No change to what anything does. One screen per commit, a before and after picture for each.

1. `App.tsx` taken apart into files: top bar, Draw's left panel (tools, colour, shade, brush, preview), the canvas and its bars, Draw's right panel, the test characters, Build. The pieces that paint and show stay together; only the screens come out.
2. The small windows first (ask, new kit, new slot, canvas size, slot settings, layer order, import), then Build, then Draw's panels.
3. `styles.css` shrinks as screens move; a class nobody uses is deleted in the same commit.
4. A check that fails when a screen makes its own button, slider or pressed look.

Look at: every screen, side by side with before. It should look tidier and otherwise the same.

### Phase 3. Palettes, and layers inside an item

Agreed with Sabrina on 2026-12-30, thinking from an empty kit and not from the sample kit. This replaces "materials" and "colour lists" as two things, and it replaces the Materials window as a phase of its own.

**The model**

- **A palette** has a name and is a grid. The rows are the colours a character can have. The columns are the shades you paint with. The app fills each row's shades from its colour; they can be tuned for all rows or for one. Names are the kit's own (Skin, Hair, Iris in the starter; Metal, Paint, Glass in another). Nothing in the app knows the word "skin".
- **Every layer has one setting: its palette.** Or "None, keeps its colours": painted or imported in real colour, no shades, and the brush gets a real colour picker only there.
- **Two switches on a palette:**
  - "One colour for the whole character": on for Skin (every layer using it changes together), off for Fabric (the coat and the hat each pick a row).
  - "Follows another palette" (the lock): its own shades, but its row moves with the other's. Lips follows Skin; Eyebrows and Beard follow Hair. This is the lock in Build, and it is all that is left of "Coloured by".
- **An eye is three palettes**: Eye white, Iris, Pupil. "Eye colour" is not a special thing.
- **Layers inside an item.** A slot gives the layers every option starts with; an option can add its own (a coat's Buttons that keep their colour, over Cloth in Fabric). This is what makes mixing grey and real colour possible, and it is what the Layers panel in Draw shows.
- **Folders arrange, palettes colour.** They disagree in real kits (eyelids are in Eyes and take Skin). A new slot starts on the palette most of its folder uses.

**Where it shows**

- Draw, on each layer: its palette, as a small menu.
- Build: under each slot, a row of dots per palette it uses, named after the palette. A palette shared by many slots shows once, at the top of the folder where most of them are (built, on `main`).
- The Palettes window: the grid. Its shade editing (the strip, the dragged boxes, the spheres, the close-up, the draft with History, Save and Cancel, the sizes) is as `docs/materials-window-plan.md` says; where that file says "material", read "palette". It also lists what uses each palette.

**From an empty kit**

New kit, then "+ New" slot "Face". It asks which palette; there are none, so you make one and add two or three colours, and the shades start as a default five. Paint in grey. "+ New" Nose: the same palette, from the list. "+ New" Mouth: a new palette that follows the first.

**The order to build it**

1. The data: palettes in place of materials and colour lists, the palette set on the layer, kit format 9, the sample kit made again. **Done, on `main` (2026-12-30):** the starter is renamed Sample (`public/kits/sample.kit.json`, `scripts/make-sample.mjs`), and a kit of another format kept in the browser is taken away on opening. Nothing looks different yet; the test of the default ramps still passes.
2. The palette shown and chosen on each layer in Draw; Build's rows named after palettes; the locks become "follows". **Done, on `main` (2026-12-30):** in Draw every layer row ends with its palette's name, which is a menu of the kit's palettes and "New palette…" (a layer that keeps its colours says so; an opening has none). In Build a colour row is titled with its palette's name, and a slot whose palette is picked in another folder says "Skin, in Base". The Materials window is titled Palettes and has, under the palette's menu, "Colours" (Its own, Follows another, None) and "One colour for the whole character"; both keep every character's colour where they can (`withColoursFrom`, `withEach` in `src/lists.ts`). The window had saved nothing since step 1 and saves again. The palettes' names in `src/copy.ts` are now Skin, Hair, Iris and so on.
3. The Palettes window, in the steps of the Materials window plan (value along the strip, the draft, the strip and boxes, add and remove a shade, spheres and close-up, the rest). **Its step 1 is done, on `main` (2026-12-30):** a palette is one list of shades, each with an id and a name; kit format 10; the defaults moved by at most 4 of 255. In the window the boxes are the shades and are picked, not dragged, until its step 4. **Its step 2 is done too:** Value is how far a shade is moved along the strip toward white or black, and the slider stops where the shade would meet the one beside it. On the strip the shades are evenly spaced, the same for every colour.
4. "None, keeps its colours" with the real colour brush.
5. Layers inside an item: add, name, order and remove on an option; the Layers panel shows them.
6. "+ New" asks for the palette, so a kit can be made from nothing.

Look at: after 2, Build and the layer rows; after 3, the window wide and on the iPad; after 5, a coat with buttons.

**Still open:** the word (Palette, or keep Material) and whether a new slot with two layers asks for a palette per layer.

**Built, on `main` (2026-12-30):** Draw and Build as tabs on the right; Character / Item and Colour / Grey under the canvas with the colour the drawn thing is shown in and "+ New"; Shade always grey; colours inside their folders in Build; Eyebrows and Beard as rows with a lock; folders that fold with the arrow on the left.

### Phase 4. Names

Things get one name each, used on screen, in menus, in the plan and in the code.

| What it is | Today | Proposed |
|---|---|---|
| Face, Nose, Eyelids, Hair | "Slot" in some places, nothing in others | **Slot** everywhere |
| Soft oval, Angular, Soft round | no word; "New face shape" | **Option** as the general word; each slot keeps its own ("face shape", "hairstyle") on its buttons |
| Skin, Front, Back, Mask | Layer | **Layer** |
| Base, Eyes, Makeup, Outfit | Folder | **Folder** |
| The menu and tiles at the top right | no name | the **Slot** panel: pick the slot, pick or add an option |
| The long list under it, titled "Slots" | "Slots" | split in two (phase 5): **Layers** and **Character** |
| Tools, Colour, Shade, Brush, the big preview | headings only | each a panel with its name: **Tools**, **Colour**, **Shade**, **Brush**, **Preview** |
| The row of people under the canvas | "Test characters" | **Test characters** |

The code says `part` where the screen says slot. It is renamed to `slot` in this phase, so code and screen agree.

These are proposals: the words are Sabrina's to choose. The phase is small once they are chosen.

### Phase 5. Dressing and drawing: Slot, Layers, Character

The problem, in Sabrina's words (2026-12-30): setting up a character before drawing is "quite convoluted". She rolls Random, sees one she likes and clicks it. To change the eye colour, the colour is on the left above Shade while the iris she is choosing is on the right. To change the hair she has to go to the Hair slot, and then "it erases my character": only the hair shows, and she has to click the character again. Then she has to find Eyelashes again, makes a new one, duplicates it, "and then my character is gone again".

Two jobs are tangled: **dressing** the character (which option, which colour) and **drawing** one thing. Three rules untangle them:

1. **Dressing never changes what is being drawn, and never hides anything.** Changing the hair is done from the Character panel, while Eyelashes stays the thing being drawn.
2. **Nothing is hidden unless you hide it.** Going to another slot, picking a test character, adding or duplicating an option: none of these change what shows. "Show only" is a button you press, and press again to undo. This replaces Whole character / Just this.
3. **A colour is chosen where the thing is chosen.** The colours of a slot sit with its options. The left side keeps only what you paint with.

The panels on the right:

- **Slot**: the menu grouped by folder (one tap to any slot, kept as it is), the options as tiles, a tile to add one, and under the tiles **the slot's colours**: the dots of its list, one tap to put a colour on the character, with the pencil to edit one and the plus to add. A slot with two colours (Mouth: lips and lipstick) has two rows.
- **Layers**: only the layers of what is being drawn, each with an eye. This is also where layers inside a drawing will go when they are built.
- **Character**: everything the character is wearing, by folder. Each row has an eye, the option worn and its colour dot. Tapping the option opens the slot's tiles right there to swap it; tapping the dot opens its colours. Nothing else changes. A pencil on the row makes that slot the one being drawn. This is the builder in small. A pin on a folder keeps it showing through "Show only".

The left side:

- **Shade** stays: the greys you paint with, shown in the colour the character is wearing, with the slim ramp.
- **Colour** leaves the left. In its place, beside the Shade title, one small dot says which colour the shades are shown in; tapping it jumps to the colours in the Slot panel.
- You always paint in grey; the colour is only how it is shown. A layer that keeps its own colours can't be painted on (eraser and lasso only), and the Shade panel says so, as now.

Also:
- The eyes are the only state for showing. A slot wearing nothing has no eye and says None.
- A slot can say what shows with it under "Show only" ("for eye makeup: the eyes and the body"), kept with the slot.
- Rows are 44 px and dragged by the row itself, with a long press on touch.
- To check when building: what tapping a colour dot does today. Sabrina expected it to change the colour on the character and it did not without the edit button.

**Decided by Sabrina (2026-12-30), and built, on `main`:**

- **Draw and Build are two tabs at the top of the right side**, not a switch at the top of the app. Draw is the thing being drawn (its options and the slots list). Build is the character: its colours and what it wears. The canvas, the tools and the test characters stay put under both, so dressing in Build never changes what is drawn. For now this is the Character panel; rows with a colour dot are a later refinement.
- **The Colour beside Shade stays, and is only for drawing.** It sets which colour the shades and the drawing are shown in. It does not change what the character wears; the character's colours are in Build. A "Put on character" button appears when the two differ.
- **Nothing hides by itself** is built: going to a slot, adding one or deleting one leaves the view alone. Whole character / Just this are still there as the switch.

So the two bullets above that say Colour leaves the left, and that the slot's colours sit under its tiles, are replaced by this.

What is left of this phase still needs a look in the running app before it is built further. The earlier design notes are in the appendix.

### Phase 6. Panels

Like Photoshop's, but no floating windows.

1. Every block in Draw is a Panel: a title, an arrow to fold it, and its own menu.
2. Three places a panel can be: the left column, the right column, the strip under the canvas. A panel is dragged by its title to another place or another spot in the column. How it is laid out is remembered in the browser, with "Reset layout" in the top bar's menu.
3. The columns and the bottom strip are resized by dragging their edge (asked for on the iPad).
4. Preview is a panel like the others and can be made as big as wanted. It keeps showing the drawing in grey and in its real colours.
5. Held upright, the iPad gets the canvas on top and the panels in two columns under it, so the canvas is no longer tiny.

Look at: the starting layout, which should be close to today's, and moving things about on the iPad.

### Phase 7. The iPad, end to end

Much of this is done by phases 1, 2 and 6. What is left is tried on the real iPad with the Pencil, one fix per commit:

- The brush ring doesn't show while the Pencil hovers. Cause not known; needs the model of iPad and Pencil.
- Pinch zoom and moving the canvas, after the first fix: still to be judged.
- Choosing a colour: replaced in phase 1 by Pixel Forge's picker; judged here.
- Anything that still needs a mouse: right-click menus get a "..." button; hover labels get a long press.
- Every screen held upright and on its side.

### Phase 8. One History

Undo, redo and the History list work the same everywhere: built, see "Undo and redo" at the top.

**Built (2026-12-30):** the list is one component (`src/History.tsx`), used in Draw and in the Palettes window, where it shows what was done since the window opened.

### The Palettes window, simpler (2026-12-30)

Decided by Sabrina:

- **What shows in several places is one component.** Blend mode and opacity are `src/BlendFields.tsx`, for a palette and for a layer that keeps its colours; History is `src/History.tsx`.
- Gone from the window: "... is always the same colour", "Darkens what is under it", "Reset palette", "Reset all" and "See on". The kit still stores fixed shades: a new palette has them from the one it was made from.
- "Colours: Follows ..." and "One colour for the whole character" were taken out and put back the same day: whoever builds a kit has to be able to set them for any palette. **Still to design:** the words and the place confuse. Nothing about which palette goes with which may be fixed in the code.
- Every picture is a different person, wearing something the palette colours. Everything else varies too, by how the kit is set up (which slots can be empty, which colours are locked or usual), never by what a slot or palette is called. Random shows other people. A colour picked by itself is on eight more.
- Close up is only there when there is something to come closer to.

### Phase 9. Clean up

- Classes, files and copy that nothing uses any more are deleted (`scripts/starter/`, the old prototype, the old source layers folder, leftovers in `styles.css`).
- `docs/plan.md` is brought up to date: the parts, the panels, the names, the Materials window.
- A short page for whoever builds next: where the parts are, the rule that screens use them, how to add one.

## Not in this plan

Functions, not interface. They keep their place in `docs/plan.md`:

- Layers inside a drawing ("quite necessary"). The Layers panel in phase 5 is made so they fit.
- How the brushes feel under the Pencil.
- Starter pictures to repaint (hair cuts, lip highlights).
- Exports that don't yet match the app (lashes carried between eye shapes, what is hidden inside a mask).
- Kit Painter inside Pixel Forge, and shared packages. Borrowing its parts makes both easier, and decides neither.

## What Sabrina has to answer

1. Order: is it right that the right side (phase 5) comes before movable panels (phase 6)? It is the part that gets in the way of building characters every day.
2. Names: is the table in phase 4 right? Above all "Slot" and "Option", and "Layers" and "Character" for the two halves of the list.
3. Still open from the Materials window: does the drag feel right, and can the row of whole characters go?

## Appendix: where this came from

- `docs/materials-window-plan.md`: the Materials window in full, with its sizes and the kit format.
- The Draw screen design chat, 2026-12-30: the showing rules and 44 px rows in phase 5 are its; its direction D (draw one thing, the list only in Build) was turned down: "it's way easier how it is right now. You see everything in one drop down."
- `local/feedback.md`: the iPad list in phase 7, resizing the sidebars, what shows per slot, the colour picker, layers inside a drawing.
- This plan's chat, 2026-12-30: components before the Materials window; the right side in two; borrow Pixel Forge's parts, icons and fonts; dressing kept apart from drawing, colours beside the options; panels that can be moved; "tune what we have, not a crazy overhaul".
- On `main` when this was written: f168918, "iPad: the Pencil drags sliders instead of writing, a smoother pinch, and a closer Close up".
