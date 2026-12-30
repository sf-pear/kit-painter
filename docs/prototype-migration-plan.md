# Prototype Migration Plan for `kit-painter`

**Status:** Complete ✅  
**Reference prototype:** `/home/sabrina/.gemini/antigravity/brain/aa8ca3eb-6512-43a4-ae6d-d679d56585eb/scratch/character-builder-poc/index.html`  
**Reference painted layers:** `/home/sabrina/.gemini/antigravity/brain/aa8ca3eb-6512-43a4-ae6d-d679d56585eb/scratch/character-builder-poc/layers/`  
**Generator skill pack:** `/home/sabrina/.gemini/antigravity/brain/aa8ca3eb-6512-43a4-ae6d-d679d56585eb/scratch/character-kit-generator-pack/`

---

## Checklist

- [x] **1. Format 6 Schema, Materials & Lists** (`src/paint/blend.ts`, `src/paint/ramp.ts`, `src/lists.ts`, `src/kit.ts`, `src/copy.ts`, `docs/kit-format.md`)
  - Add `"skin-ink"` and `"skin-makeup"` blends + `skinLuminance` + `skinBlended` closed-form single-pass formula.
  - Add default `"makeup"` material (`source: "own"`, `base: 1`, `blend: "skin-makeup"`) and preserve `blend` in `readMaterials`.
  - Add `"headwear"` list (4 colours) and update `"makeup"` list (4 wearable shades).
  - Bump `FORMAT = 6`; add `Layer.snap`, `Layer.warpsWithBuild`, `Layer.makeupMask`, `Layer.clipToBase`, `Character.build` (`-12..+18`), `Doc.buildBand` (`485/768..635/768`).
  - Update `USUAL_PARTS` and `CANVASES` to locked `Body → Clothes → Head` stack with separate `Headwear`, `Body tattoos`, `Blush`, `Eye makeup`, and 2-layer `Mouth (Lips + Lipstick)`.

- [x] **2. Renderer, Opening-Curve Snap, Build Warp & Exports** (`src/paint/snap.ts`, `src/paint/tone-map.ts`, `src/bake.ts`, `src/export.ts`, `src/kit-picture.ts`)
  - Implement `src/paint/snap.ts` (stereo left/right eye `Opening` upper-curve `yTop(x)` extraction, smoothed lash root `yBot(x)`, rigid outer 20% wing + `0.22` wing lift, cached offscreen warp).
  - Update `tone-map.ts` WebGL fragment shader for `skin-ink` / `skin-makeup` blends (using `skinLum` uniform), smoothstep horizontal `build` warp (`build` + `buildBand` uniforms), and `clipToBase` / `snap` support.
  - Mirror exact `skinBlended`, `build` warp, and `snap` in `src/bake.ts`, `src/export.ts` (Godot `GAME_FORMAT = 4` shaders), and `src/kit-picture.ts`.

- [x] **3. Makeup Artist Mode, Makeup Brushes, Multi-Eye Preview & Build Slider** (`src/brushes/index.ts`, `src/PartSettings.tsx`, `src/LayerBlend.tsx`, `src/people.ts`, `src/BuilderPanel.tsx`, `src/App.tsx`)
  - Free-form soft coverage mask painting on `makeupMask` layers (`Blush`, `Eye makeup`, `Mouth · Lipstick`) with live colour preview and Mirror auto-enabled for Blush & Eye makeup.
  - Add Makeup Brush presets (`Powder / Blush` large ultra-soft, `Blender` medium soft, `Liner / Lip Liner` fine crisp).
  - In `Build` mode: clamped `Build` slider (`-12%` to `+18%` + `Reset`); calibrate Blush strength ceiling (`20%–50%`); hide Blush/Lipstick colour & strength controls when off.
  - Live multi-eye-shape preview via `People.tsx` when editing `snap`-linked layers (`Eyelashes`, `Eye makeup`).
  - Add `Snap to opening` and `Warps with Build` controls in `PartSettings.tsx`.

- [x] **4. Toggleable `Auto` Levels on Import** (`src/ImportImages.tsx`, `src/LevelsPanel.tsx`)
  - Tri-state per-item levels (`"auto" | "raw" | "manual"`), defaulting to `"auto"` when `commonGrey` deviates from `material.base * 255` by `> 8`.
  - One-click `Auto / Raw` toggle in `LevelsPanel` + bulk toggle in `ImportImages` footer + `Snap to Auto` from manual override.

- [x] **5. Painted Starter Kit Migration** (`scripts/make-starter.mjs`, `public/kits/starter.kit.json`)
  - Rewrite `scripts/make-starter.mjs` to build Format 6 `public/kits/starter.kit.json` directly from the verified painted `layers/` PNGs (zero procedural placeholder art), including `body_base`, `head_oval/angular/round`, `ears_human/pointed_painted`, `tattoo_neck_roses`, `tattoo_swallows`, `outfit_constable/blacksmith`, `age_weathered_painted`, `mouth_*` + `lipmask`, 6-part eyes + 4 painterly lids + `lashes_dramatic` (snapped), 6 brows, 7 split hair back/front pairs, `headwear_headwrap`, `earrings_painted`, plus starter Blush & Eye makeup soft masks.

- [x] **6. Tests & Production Build** (`test/kit.test.mjs`, `test/lists.test.mjs`)
  - Add tests for `skinBlended`, `snap.ts`, `build` clamping, and Format 6 starter kit integrity.
  - Run `npm test` and `npm run build` cleanly.
