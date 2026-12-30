# Materials window: the plan (2026-12-30)

For the user to read, then for the session that builds it. Nothing here is built. No app code, tests or `docs/` were changed, and nothing was committed. Based on `main` at b601603 and on `materials-window-feedback.md` beside this file.

A clickable mockup of all of this (the fourth one, after three rounds of the user's feedback) is in the planning chat ("Kit Painter: Materials window plan"): eye colour and skin, with dragging, adding and removing shades, spheres, a close-up of the real iris and face, Save and Cancel, and a Wide / Narrow switch. It was not checked in a browser by the planner, so if something in it doesn't respond, that is the mockup and not the plan.

## The idea in four rules

1. **A material is one list of shades, dark to light.** Each shade has a name, the grey it is painted with, and a colour. Nothing else is on the ramp: no "places" beside "points".
2. **A grey keeps its meaning.** What was painted as core shadow stays core shadow. Tuning changes the colour a shade has, never which grey it is.
3. **What is picked is what changes.** A shade, for all colours or for one. How a shade looks can differ per colour. Which shades there are, their names and their greys belong to the material.
4. **Nothing is kept until Save.**

## 1. What dragging means

- The strip is the material's colours, from black, through its own shades, to white. It does not move while a box is dragged.
- Each shade's box sits under the colour it has. Dragging it toward light gives it a lighter colour; toward dark, a darker one. The swatch in the box, the spheres and the close-up follow the drag.
- Dragging is the Value slider. It is one number shown two ways: the box, and the slider below. Value now means "this far along the strip toward white (+1) or black (-1)", in place of today's "lightness times something". Saturation and Temperature stay as they are, on top.
- A box stops before its neighbours, so shades never cross.
- **One colour or all:** the same as the sliders today. With All picked the drag is for every colour. With one colour picked it is for that one, on top of what is shared; "Same as the others" clears it.
- **Finished drawings:** their greys are untouched. A drawing changes only in the way that was asked for (core shadow got lighter, everywhere core shadow was painted). The one thing that changes what a painted grey means is removing a shade.
- Today's drag (move which grey has the colour) is gone, and nothing replaces it. A shade's grey is given once, when the shade is made (halfway between its neighbours), and the window has no control for it. The user found a grey slider confusing beside the drag, and it was: two handles that both look like "move the shade".

Why not keep the Value slider separate from the drag: two controls that both lighten, with different sums, is the kind of thing that makes the window hard to trust.

## 2. How many shades

- A material has 2 to 9 shades. Every one has a box and the three sliders.
- **Add:** a "+" box at the right end of the row of shade boxes, the same height as them, puts one after the picked shade, halfway to the next in grey and in colour, and picks it. At nine it says so.
- **Rename:** a pencil right after the picked shade's name ("Core shadow ✎ 🗑  all eye colours") asks for a new name for that shade. Its tooltip says "Rename Core shadow", so it is clear what is renamed. No loose "Rename" and "Remove" words. The starting shades have their words in the app until renamed, as material names do.
- **Remove:** the bin beside the pencil ("Remove Core shadow") takes the picked shade out. Greys painted with it then take the colours between its neighbours. Base can't be removed (it is the picked colour); two is the least.
- **Base** is a shade like the others, marked as the one that is the picked colour and the grey painting starts on.
- **Draw** shows the same list: one swatch per shade, in order, all one size, with the slim ramp under them as now. `swatchesOf` and its special case for ink go.
- Colours between two shades are mixed. Before the first shade and after the last, the colour stays.
- A shade with a fixed colour (the white catchlight, everything in Plain and Ink) is a shade like any other and can be tuned. The rule "the catchlight is nobody's to tune" goes.

What the defaults become (greys 0 to 1; the names in *italics* are new, and can be renamed in the window):

| Material | Shades |
|---|---|
| skin | Occlusion shadow 0, Line .32, Core shadow .55, *Shadow* .7, Halftone .79, Base .86, Highlight .94 |
| shadow | Occlusion shadow 0, Core shadow .42, Base .84 |
| lips | Occlusion 0, Core .35, Halftone .52, Base .68, Highlight .92 |
| hair, brows, beard, own | Occlusion 0, Core .24, Halftone .39, Base .54, Highlight .76, Shine .94 |
| eyes | Occlusion 0, Core .35, Base .62, Highlight .88, Catchlight 1 (fixed white) |
| whites | Occlusion 0, Core .4, Halftone .72, Base .9, Highlight 1 |
| pupil | Occlusion 0, Base .3, *Light* .65, Highlight 1 |
| fabric | Occlusion 0, Core .24, Halftone .39, Base .54, *Light* .76, Highlight 1 |
| leather | Occlusion 0, Core .24, Halftone .39, Base .54, *Light* .76, Highlight .88, Shine .96 |
| metal | Occlusion 0, Core .24, Halftone .4, Base .54, *Light* .7, Highlight .84, Shine .94 |
| plain | Occlusion 0, Core .35, Halftone .6, Base .84, *Light* .96, Highlight 1 |
| ink | *Black* 0, Base .2, *White* 1 |
| makeup | Occlusion 0, Core .28, Halftone .44, Base .6, Highlight .84, *Light* 1 |
| lipstick | Occlusion 0, Core .35, Halftone .52, Base .68, Highlight .92, *Light* 1 |

- A last step at 1 that only repeated the one before it is dropped: "after the last shade the colour stays" gives the same bytes.
- A Halftone that sat between two points (hair, lips, fabric, leather, makeup, lipstick) and ink's Base become real shades, with the colour the ramp has there. That can move a ramp by a hair. The builder measures it (the earlier measure for a similar change was at most 2 of 255) and takes a new saved copy for the "looks as before" test, once, in the same commit.

## 3. The strip and its boxes

- One strip. With All picked it is one band per colour; with one colour, one tall band.
- Boxes are all one size, in one row, on every screen. Wide: 62 px, a swatch with the name under it in two fixed lines. Narrow: 34 px, swatch only; the picked shade's name is in the line under the row, as it already is.
- A box that would lie over another is nudged sideways. A short line from each box points at its true spot on the strip, and the picked one's line is bold.
- With All picked a box's swatch is striped, one stripe per colour.
- If nine boxes don't fit, they all get narrower together. They never wrap.
- The grey numbers 1 to 9 leave the window, since the strip is no longer the greys. Draw still says which grey the brush is on.
- Arrow keys on a box move it, as now.

## 4. The previews

- **A sphere per colour**, shaded with the material's ramp. Every shade gets a band of the same width on it, whatever its grey, so skin (whose shades are bunched up near white) reads as well as hair. Each sphere is the button that picks its colour; "All" is first. A colour with tuning of its own says "· tuned".
- **One close-up of the real feature**: the character's own drawing for that material, cropped to what is worn (not to every option, as today), with a small Colour / Grey switch under it (one pill with two halves, as Draw's own switches are, not two buttons). In colour it is in the picked colour; with All, in the character's own.
- Random stays, beside the close-up, to see another character and other options.
- "Whole character" goes, and with it the row of whole characters. The canvas behind the window is the whole character.
- Wide: close-up on the left, spheres on the right. Narrow: the close-up with its switch on top, centred, then the spheres under it in columns, four or five across on a phone. Never one sphere per row.
- The sphere is drawn by code. That is an interface preview, which was asked for; no art is made by it.

## 5. Save, Cancel, History, Escape

- The window works on a draft of the kit's materials. The previews in the window show the draft. The canvas behind doesn't change until Save.
- **History** is how anything is taken back. Top right: undo, redo, and a History button that opens the list of steps, the same list Draw has. The first line is "As opened"; every drag or click after it is a line in plain words ("Core shadow lighter", "Added Shade 6", "Blue same as the others", "Blend mode: Multiply"). Clicking a line goes back to it; the lines after it go faint and can be clicked again, until something new is done.
- **Save** puts the draft in the kit as one step ("Materials") in the app's main History, and closes. Taking that step back in the main History takes back everything that visit to the window did.
- **Cancel** closes and keeps nothing: the same as clicking "As opened" and then Save. If anything was changed it asks first: "Discard changes?" with Discard and Keep editing.
- **Escape** is Cancel. If a menu or a name box is open, Escape closes that first.
- Clicking outside the window does nothing.
- Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y step through the window's own History while it is open.
- New, renamed and deleted materials are steps in it too.
- **No reset buttons.** "Reset material" and "Reset all" go: the user could not tell them from Cancel, and for a material of your own "reset" had no clear meaning. The only one left is "Same as the others", which shows when one colour is picked and has tuning of its own.
- One list component for History, used by Draw and by this window, so it looks and works the same in both.

What this gives up: after Save, and once the main History is gone (the app was closed), there is no button that brings a material back to how the app made it. The user chose this.

## Sizes

The user said the first mockup looked beautiful and later ones did not when things stretched. So nothing in the window stretches to fill a row except the strip and the sliders. Built to these, in CSS pixels:

| Thing | Wide | Narrow (under 640) |
|---|---|---|
| Close-up | 112 x 140, picture fitted inside | the same, centred |
| Sphere | 56 x 56 | up to 56, square |
| Sphere button | 68 wide (56 + 6 padding each side), name under it at 12 px; in a row that wraps, 8 gap; never wider | columns of at least 52, 6 gap: five across at 340 |
| Strip | 44 high for one colour; 13 per colour for All | the same |
| Line from box to strip | 10 high | the same |
| Shade box | 62 wide: swatch 26 high, name in two lines of 11 px | 34 wide, swatch only |
| Add shade | 34 wide, as high as the boxes, dashed border | the same |
| Gap between boxes | 4 at least | the same |
| Icon buttons (undo, redo, History, new, rename, remove) | 30 x 30 | the same |
| Colour / Grey | one pill, halves 24 high | the same |
| Slider row | label 86, word 40, slider, word 40 | the same |
| Window | as now: up to 980 wide, 14 padding, 12 between rows | full width |

These are the mockup's numbers, in the mockup's light look. In the app they take the app's own dark colours, borders and button styles; only the sizes and the arrangement carry over. The builder shows the user a screenshot of the real window, wide and narrow, after step 4 and again after step 6, before going on.

## The top of the window

- The material menu, with a "+" right beside it on the same line for a new material (tooltip "New material"). It never drops to a line of its own.
- Undo and redo are top right; Save and Cancel bottom right.

## 6. Advanced settings

The fold is called **Advanced settings**. It has two things:

- **Blend mode and opacity**, side by side on a wide screen and one under the other on a narrow one (under 640 px, where `.morecols` already goes to one column): the menu (Normal, Multiply, Overlay, Soft light, Ink on skin, Makeup on skin, the ones `src/paint/blend.ts` already has), then the opacity slider and its number, as a layer row in a drawing app has them. "Darkens what is under it" goes.
- **"Catchlight is always the same colour"**, a tick box for the picked shade, with a colour dot when ticked. Unticked, the shade follows the picked colour like the others.

Rename and Delete for a material of your own are in a "..." menu beside the material menu, not here.

**"Colour from" goes from the window.** It asked which of the character's colours a material takes, which is a question only a new material has, and it let you say nonsense such as "eye colour follows the hair colour". Now a new material asks two things when it is made: its name, and "Start from" with the kit's materials (the one that is open is picked). It takes its colour the way the one it started from does: start from Hair and it follows the hair colour, from Fabric and each layer gets colours of its own, from Plain and its colours are fixed. `source` stays in the kit; nothing in the window changes it afterwards.

Gone from the window: the second strip with round marks, "Point", "Position", "Add point", "Remove point", "Colour from", "Reset material", and any control for a shade's grey.

## Before the window: the app's parts

The window is built from the app's shared parts, which come first. That work, and where this window sits in the order, is in `docs/ui-plan.md` (phases 1 to 3).

## 7. Kit format, starter, build order

**Format 9.** A material becomes:

```
{ id, name?, from?, source, shades, base, tune?, opacity, blend? }
shades: [{ id, name?, at, light, white, chroma, hue, limit } or { id, name?, at, fixed }], dark to light
base:   the id of the shade that is the picked colour
tune:   { all?, colours? }, each by shade id: { value, saturation, temperature }, -1 to 1
blend:  absent means normal
```

- Gone: `steps`, `places`, `multiply`, and `base` as a number. Ink gets `blend: "multiply"`. `blendOf(m)` is just `m.blend ?? "normal"`; `App.tsx:245` asks `blendOf` instead of `material.multiply`.
- `value` keeps its name and range and gets the new meaning from section 1.
- `PLACES`, `placesOf`, `movePlace`, `moveStep`, `marksOf`, `swatchesOf` go; a small `shadesOf` / `baseAt(m)` replaces what still needs them (`startShade` in `App.tsx`, `LevelsPanel`'s `base`, `MAKEUP_BASE` in `scripts/make-starter.mjs`).
- The Godot export's `kit.json` writes `base` as the grey it always was, and the shades where it wrote steps, already tuned. If its fields change, its own format number goes up, as `docs/kit-format.md` says.
- `FORMAT` is 9 in `src/kit.ts` and `scripts/make-starter.mjs`; the starter is made again; `docs/kit-format.md` gets the new rows.

**Build order.** Each step is one commit, with `npm test` and `tsc --noEmit` clean. Nothing is pushed.

1. **Shades as data.** The new material shape, format 9, defaults from the table, `blend` alone, `tune` by shade id, starter made again, `docs/kit-format.md`. The window and Draw are changed only as much as they need to keep working (the boxes are the shades; the old "More" strip goes). Tests: defaults against the new saved copy, and within 2 of 255 of the old one; exports still equal the app's ramps.
2. **Value is along the strip.** The sums in `ramp.ts`. Tests: on every material and every shade, more Value is lighter and less is darker, in every colour; untouched is unchanged; one colour on top of all still adds up; shades can't cross.
3. **A draft, with Save, Cancel and History.** The window edits a draft; previews are drawn from it; the History list is taken out of `App.tsx` as one component and used by Draw and by the window, with a label for every step; Save is one step in the main History; Escape and the question on Cancel; the reset buttons go.
4. **The strip and the boxes.** The fixed strip from black to white, one-size boxes with their lines, dragging as Value, the nudging, narrow screens, grey beside the name.
5. **Add, rename, remove.** In the window, and the same list as swatches in Draw.
6. **Previews.** Spheres per colour, one close-up cropped to what is worn, Colour / Grey, Random; the row of whole characters goes.
7. **Advanced settings and New material.** The fold with blend mode and opacity on one line and the fixed colour tick; "Start from" when a material is made; the "..." menu for a material of your own. Old copy removed.
8. **Words.** The "Materials" and "Tuning" parts of `docs/plan.md` rewritten to say this (that file has another session's uncommitted lines: only add to it once those are in).

Steps 1 and 2 change what is stored and how it looks; 3 to 7 are the window. After step 4 the complaint that started this (drag toward light, it gets darker) is gone, so that is a good place for the user to try it.

## What the user has to answer

1. Does the drag feel right in the mockup: the strip stays still, the box moves along it, and the Value slider moves with it?
2. Is it right that the row of whole characters goes, leaving the spheres and one close-up?

Answered so far (2026-12-30):
- First mockup: wide is "quite okay". New material beside the menu, columns on narrow, a switch for Colour / Grey, add shade at the shade bar, rename and remove made clear: all in.
- After Save there is no way back to a material as the app made it, and none is wanted: "History is enough". No saved versions.
- Second mockup: "Coloured by" confused and is gone from the window (asked once, as "Start from", when a material is made). The grey slider is gone. Blend mode and opacity share a line. Reset material is gone; History, as in Draw, takes its place.

Smaller things decided here that are easy to change later: Cancel asks before discarding; at most nine shades; the new names Shadow, Light, Black and White in the defaults.

## Not in this plan

- Presets (a saved set of values for all materials), stepped ramps for pixel art, and starting from a palette: still in `docs/plan.md`, untouched by this.
- The component audit itself (see "Before the window"): this plan says it comes first and what it must cover, but the list of every control on every screen is not made yet.
- One History for the whole app. The user wants undo, redo and the History list to be the same everywhere (Draw, this window, and the other places that have undo). This plan does it for Draw and this window with one shared list. Build, the colour lists and the rest should follow, and that is its own piece of work: find every place with its own undo, and decide whether they share one list or each has its own.
- `LayerBlend.tsx` calls its menu "Type"; it could say "Blend mode" too, for one word everywhere. One line, separate commit.
- The Draw screen's layout (the paused design in `draw-screen-design.md`).
