/**
 * Builds public/kits/starter.kit.json (Format 7) directly from a folder of painted PNG layers.
 *   node scripts/make-starter.mjs <layers-folder> [out-path]
 * Requires ImageMagick 7 (`magick`). This script alone makes the file: never patch the kit by hand, change this instead.
 * A layer is looked for in scripts/starter-layers/ first, then in the folder given. Kept there: the good Long wavy
 * pair, because the one in the layers folder was cut again on 29 Dec and now fades out at ear height.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: node scripts/make-starter.mjs <layers-folder> [out-path]");
  process.exit(1);
}
const out = process.argv[3] ?? fileURLToPath(new URL("../public/kits/starter.kit.json", import.meta.url));

const FORMAT = 7;
const SIDE = 768;
const EYE_LEFT = 318;
const EYE_RIGHT = 450;
const EYE_Y = 344;
const EYE_SIZE = 104;
const BROW_TARGET_MEDIAN = 108;

const magick = (args, input) => execFileSync("magick", args, { input, maxBuffer: 1 << 28 });

// ----- Palette & materials (Format 7) -----
const TONES = [
  { id: "pale", name: "Pale", colour: "#f4d8c8" },
  { id: "medium", name: "Medium", colour: "#c89068" },
  { id: "brown", name: "Brown", colour: "#8a5a3c" },
  { id: "deep", name: "Deep", colour: "#45271b" },
];

const makeList = (id, name, entries) => ({
  id,
  name,
  colours: entries.map(([colourName, colour]) => ({
    id: `${id}-${colour.slice(1).toLowerCase()}`,
    name: colourName,
    colour,
  })),
});

const LISTS = [
  makeList("hair", "Hair", [["Brown", "#4a3022"], ["Black", "#242026"], ["Auburn", "#9e4324"], ["Blonde", "#c99b52"]]),
  makeList("eyes", "Eyes", [["Green", "#3c8c5c"], ["Blue", "#4b7cb5"], ["Brown", "#7a5332"], ["Amber", "#c4822e"]]),
  makeList("eyeball", "Eyeball", [["Natural", "#ece6e0"], ["Bloodshot", "#e0b4ae"], ["Amber", "#e0c581"], ["Black", "#2c2634"]]),
  makeList("pupil", "Pupil", [["Dark", "#120e12"], ["Crimson", "#7c1a20"], ["Golden", "#c9962e"], ["Pale", "#d8d4d0"]]),
  makeList("clothes", "Clothes", [["Blue", "#35507f"], ["Red", "#a83840"], ["Cream", "#e8e4dc"], ["Charcoal", "#2b2b33"]]),
  makeList("headwear", "Headwear", [["Plum", "#5a3d66"], ["Rust", "#7a3b34"], ["Slate", "#324c5c"], ["Moss", "#3e5942"]]),
  makeList("accessories", "Accessories", [["Gold", "#b9a063"], ["Copper", "#c9803a"], ["Red", "#a83840"], ["Charcoal", "#2b2b33"]]),
  makeList("makeup", "Makeup", [["Rose", "#a65152"], ["Berry", "#8c2f39"], ["Wine", "#591a26"], ["Terracotta", "#9c5844"]]),
];

// The app's own, so the two never differ.
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
const MATERIALS = (await vite.ssrLoadModule("/src/paint/ramp.ts")).DEFAULT_MATERIALS;
await vite.close();

// ----- Image processing helpers -----
const OWN_LAYERS = fileURLToPath(new URL("./starter-layers/", import.meta.url));
const filePath = (name) => {
  const own = join(OWN_LAYERS, `${name}.png`);
  return existsSync(own) ? own : join(folder, `${name}.png`);
};
const hasFile = (name) => existsSync(filePath(name));
const toDataUrl = (pngBuf) => `data:image/png;base64,${pngBuf.toString("base64")}`;

function dimensionsOf(src, inputBuf) {
  const [w, h] = magick(["identify", "-format", "%w %h", src], inputBuf).toString().trim().split(" ").map(Number);
  return [w, h];
}

/** Encodes a 768x768 RGBA buffer to either full RGBA PNG (`keep`) or grey+alpha PNG (`color-type=4`). */
function encodeCanvas(rgba, { keep = false, whiteMask = false } = {}) {
  if (rgba.length !== SIDE * SIDE * 4) throw new Error(`Expected ${SIDE}x${SIDE} RGBA buffer, got ${rgba.length} bytes`);
  if (keep) {
    const clean = Buffer.from(rgba);
    for (let i = 0; i < clean.length; i += 4) {
      if (clean[i + 3] === 0) clean[i] = clean[i + 1] = clean[i + 2] = 0;
    }
    return magick([
      "-size", `${SIDE}x${SIDE}`, "-depth", "8", "rgba:-",
      "-strip", "-define", "png:compression-level=9", "-define", "png:color-type=6", "png:-",
    ], clean);
  }
  const graya = Buffer.allocUnsafe(SIDE * SIDE * 2);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 2) {
    const a = rgba[i + 3];
    if (a === 0) {
      graya[j] = 0;
      graya[j + 1] = 0;
    } else if (whiteMask) {
      graya[j] = 255;
      graya[j + 1] = a;
    } else {
      graya[j] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
      graya[j + 1] = a;
    }
  }
  return magick([
    "-size", `${SIDE}x${SIDE}`, "-depth", "8", "graya:-",
    "-strip", "-define", "png:compression-level=9", "-define", "png:color-type=4", "png:-",
  ], graya);
}

/** Loads a full-canvas or centered-subrect PNG into a 768x768 raw RGBA buffer. */
function loadCanvasRgba(name, { at } = {}) {
  const path = filePath(name);
  if (!existsSync(path)) throw new Error(`Missing required layer PNG: ${path}`);
  const [w, h] = dimensionsOf(path);
  let args;
  if (at) {
    const [cx, cy, targetW] = at;
    args = [
      path, "-alpha", "on", "-virtual-pixel", "transparent",
      "-define", `distort:viewport=${SIDE}x${SIDE}+0+0`,
      "-distort", "SRT", `${w / 2},${h / 2} ${targetW / w} 0 ${cx},${cy}`,
      "+repage", "-depth", "8", "rgba:-",
    ];
  } else if (w !== SIDE || h !== SIDE) {
    args = [path, "-alpha", "on", "-resize", `${SIDE}x${SIDE}!`, "-depth", "8", "rgba:-"];
  } else {
    args = [path, "-alpha", "on", "-depth", "8", "rgba:-"];
  }
  return magick(args);
}

/** Spreads (or, `grow` false, shrinks) a mask by `r` pixels, in a square. */
function spread(mask, r, grow) {
  const pass = (from, step, line) => {
    const to = new Uint8Array(from.length);
    for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) {
      let hit = !grow;
      for (let d = -r; d <= r; d++) {
        const on = b + d >= 0 && b + d < SIDE && from[a * line + (b + d) * step];
        if (grow ? on : !on) { hit = grow; break; }
      }
      to[a * line + b * step] = hit ? 1 : 0;
    }
    return to;
  };
  return pass(pass(mask, 1, SIDE), SIDE, 1);
}

/** Where a picture has only faint, thin paint: a line a pixel or two wide, not the edge of something thicker or darker. */
function thinPaint(rgba, strands = true) {
  const over = (least) => Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (rgba[i * 4 + 3] > least ? 1 : 0));
  // The outline is never quite solid, so anything stronger is a drawn strand.
  const strand = spread(over(strands ? 215 : 255), 1, true);
  const thick = spread(spread(over(90), 1, false), 2, true);
  return strand.map((n, i) => (!n && !thick[i] && rgba[i * 4 + 3] ? 1 : 0));
}

/**
 * The dummy's outline was left in these pictures. It is the same line in all of them, and the drawings are not,
 * so thin paint found in the same place in three of them is the outline. (In two it can be two strands crossing.)
 */
const OUTLINED = ["hair_short_chroma_back", "hair_short_chroma_front", "hair_bun_chroma_back", "hair_bun_chroma_front", "ears_pointed_painted", "earrings_painted"];
let outline;
function dummyOutline() {
  if (outline) return outline;
  const seen = new Uint8Array(SIDE * SIDE);
  for (const name of OUTLINED) spread(thinPaint(loadCanvasRgba(name)), 1, true).forEach((on, i) => { seen[i] += on; });
  outline = seen.map((n) => (n > 2 ? 1 : 0));
  return outline;
}

/** Loads a full-canvas picture and takes the dummy's outline off it. Without `strands` in the drawing, any thin line goes. */
function loadClean(name, { strands = false } = {}) {
  const rgba = loadCanvasRgba(name);
  const line = strands ? dummyOutline() : null;
  let gone = 0;
  thinPaint(rgba, strands).forEach((on, i) => { if (on && (!line || line[i])) { rgba[i * 4 + 3] = 0; gone++; } });
  console.log(`${name}: ${gone} outline pixels taken off`);
  return rgba;
}

/** Places a single-eye image at both left (318, 344) and right (450, 344) eye slots on a 768x768 RGBA buffer. */
function placeEyePairRgba(src, { scale = 1, dy = 0, mirror = false, inputBuf, dims } = {}) {
  const [w, h] = dims ?? dimensionsOf(src, inputBuf);
  const tw = EYE_SIZE * scale;
  const cy = EYE_Y + dy * (EYE_SIZE / 512);
  const args = [
    src, "-alpha", "on", "+write", "mpr:eye", "+delete",
    "-size", `${SIDE}x${SIDE}`, "xc:none",
    "(", "mpr:eye", "-virtual-pixel", "transparent", "-define", `distort:viewport=${SIDE}x${SIDE}+0+0`,
    "-distort", "SRT", `${w / 2},${h / 2} ${tw / w} 0 ${EYE_LEFT},${cy}`, "+repage", ")",
    "-compose", "Over", "-composite",
    "(", "mpr:eye", ...(mirror ? ["-flop"] : []), "-virtual-pixel", "transparent", "-define", `distort:viewport=${SIDE}x${SIDE}+0+0`,
    "-distort", "SRT", `${w / 2},${h / 2} ${tw / w} 0 ${EYE_RIGHT},${cy}`, "+repage", ")",
    "-compose", "Over", "-composite",
    "-depth", "8", "rgba:-",
  ];
  return magick(args, inputBuf);
}

/** Splits iris_detail_painted.png into dark pupil (lum < 128) and bright catchlight (lum >= 128) eye-pair buffers. */
function splitIrisDetail(name) {
  const path = filePath(name);
  if (!existsSync(path)) throw new Error(`Missing required layer PNG: ${path}`);
  const [w, h] = dimensionsOf(path);
  const px = magick([path, "-alpha", "on", "-depth", "8", "rgba:-"]);
  const pupilPx = Buffer.alloc(w * h * 4);
  const shinePx = Buffer.alloc(w * h * 4);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (a === 0) continue;
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    if (lum < 128) {
      pupilPx[i] = pupilPx[i + 1] = pupilPx[i + 2] = 76;
      pupilPx[i + 3] = a;
    } else {
      shinePx[i] = shinePx[i + 1] = shinePx[i + 2] = 252;
      shinePx[i + 3] = a;
    }
  }
  const pupilPng = magick(["-size", `${w}x${h}`, "-depth", "8", "rgba:-", "png:-"], pupilPx);
  const shinePng = magick(["-size", `${w}x${h}`, "-depth", "8", "rgba:-", "png:-"], shinePx);
  return {
    pupil: placeEyePairRgba("png:-", { scale: 0.74, dy: -12, mirror: false, inputBuf: pupilPng, dims: [w, h] }),
    shine: placeEyePairRgba("png:-", { scale: 0.74, dy: -12, mirror: false, inputBuf: shinePng, dims: [w, h] }),
  };
}

/** Generates a soft white-RGB + smooth elliptical radial-gradient-alpha mask PNG (exact prototype falloff, zero stray pixels). */
/** The grey that is makeup's own colour. */
const MAKEUP_BASE = Math.round(MATERIALS.find((m) => m.id === "makeup").base * 255);
function makeSoftMaskPng(blobs) {
  const alpha = new Float32Array(SIDE * SIDE);
  for (const [cx, cy, rx, ry, rotRad, strength] of blobs) {
    const cos = Math.cos(-rotRad);
    const sin = Math.sin(-rotRad);
    const pad = Math.ceil(Math.max(rx, ry)) + 2;
    const x0 = Math.max(0, Math.floor(cx - pad));
    const x1 = Math.min(SIDE - 1, Math.ceil(cx + pad));
    const y0 = Math.max(0, Math.floor(cy - pad));
    const y1 = Math.min(SIDE - 1, Math.ceil(cy + pad));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const lx = (dx * cos - dy * sin) / rx;
        const ly = (dx * sin + dy * cos) / ry;
        const r = Math.hypot(lx, ly);
        if (r >= 1) continue;
        // Prototype radial gradient stops: 0.05 -> 1.0, 0.55 -> 0.48, 1.0 -> 0.0
        let f;
        if (r <= 0.05) f = 1;
        else if (r <= 0.55) f = 1 - ((r - 0.05) / 0.5) * 0.52;
        else f = 0.48 * (1 - (r - 0.55) / 0.45);
        const a = f * strength;
        const idx = y * SIDE + x;
        // Porter-Duff source-over accumulation across multiple blobs
        alpha[idx] = a + alpha[idx] * (1 - a);
      }
    }
  }
  const graya = Buffer.allocUnsafe(SIDE * SIDE * 2);
  for (let i = 0, j = 0; i < alpha.length; i++, j += 2) {
    const a8 = Math.min(255, Math.max(0, Math.round(alpha[i] * 255)));
    graya[j] = a8 > 0 ? MAKEUP_BASE : 0;
    graya[j + 1] = a8;
  }
  return magick([
    "-size", `${SIDE}x${SIDE}`, "-depth", "8", "graya:-",
    "-strip", "-define", "png:compression-level=9", "-define", "png:color-type=4", "png:-",
  ], graya);
}

/** Computes median-calibrated Levels gamma to align an eyebrow's median grey to target (108). */
function browLevelsFor(rgba, target = BROW_TARGET_MEDIAN) {
  const greys = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] > 153) greys.push(Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]));
  }
  if (!greys.length) return undefined;
  greys.sort((a, b) => a - b);
  const median = greys[greys.length >> 1];
  if (median <= 0 || median >= 255) return undefined;
  const rawGamma = Math.log(median / 255) / Math.log(target / 255);
  const gamma = Math.min(10, Math.max(0.1, Math.round(rawGamma * 100) / 100));
  return gamma === 1 ? undefined : { black: 0, white: 255, gamma };
}

// ----- Build parts, pictures, and levels -----
const pictures = {};
const levels = {};
const put = (optionId, layerId, pngBuf) => { pictures[`${optionId}:${layerId}`] = toDataUrl(pngBuf); };

// Body
const bodyPart = {
  id: "body", name: "Body", group: "Base",
  layers: [{ id: "body-skin", name: "Skin", material: "skin", warpsWithBuild: true }],
  options: [{ id: "body-base", name: "Base" }],
};
put("body-base", "body-skin", encodeCanvas(loadCanvasRgba("body_base")));

// Body tattoos (full RGBA, skin-ink blend, warps with build)
const bodyTattooOptions = [{ id: "bodytattoos-neck-roses", name: "Neck roses", file: "tattoo_neck_roses" }];
if (hasFile("tattoo_swallows")) {
  bodyTattooOptions.push({ id: "bodytattoos-swallows", name: "Collarbone swallows", file: "tattoo_swallows" });
}
const bodyTattoosPart = {
  id: "bodytattoos", name: "Body tattoos", group: "Tattoos & Marks", many: true,
  layers: [{ id: "bodytattoos-ink", name: "Ink", material: "ink", keep: true, blendId: "tattoo", warpsWithBuild: true }],
  options: bodyTattooOptions.map(({ id, name, file }) => {
    put(id, "bodytattoos-ink", encodeCanvas(loadCanvasRgba(file), { keep: true }));
    return { id, name };
  }),
};

// Clothes (full RGBA, warps with build)
const clothesPart = {
  id: "clothes", name: "Clothes", group: "Outfit", canBeEmpty: true,
  layers: [{ id: "clothes-colour", name: "Colour", material: "own", keep: true, warpsWithBuild: true }],
  options: [
    ["clothes-constable", "Constable greatcoat", "outfit_constable"],
    ["clothes-blacksmith", "Blacksmith apron", "outfit_blacksmith"],
  ].map(([id, name, file]) => {
    put(id, "clothes-colour", encodeCanvas(loadCanvasRgba(file), { keep: true }));
    return { id, name };
  }),
};

// Ears
const earsPart = {
  id: "ears", name: "Ears", group: "Base",
  layers: [{ id: "ears-skin", name: "Skin", material: "skin" }],
  options: [
    ["ears-human", "Human", "ears_human"],
    ["ears-pointed", "Pointed", "ears_pointed_painted"],
  ].map(([id, name, file]) => {
    put(id, "ears-skin", encodeCanvas(OUTLINED.includes(file) ? loadClean(file) : loadCanvasRgba(file)));
    return { id, name };
  }),
};

// Face
const facePart = {
  id: "face", name: "Face", group: "Base",
  layers: [{ id: "face-skin", name: "Skin", material: "skin" }],
  options: [
    ["face-oval", "Soft oval", "head_oval"],
    ["face-angular", "Angular", "head_angular"],
    ["face-round", "Soft round", "head_round"],
  ].map(([id, name, file]) => {
    put(id, "face-skin", encodeCanvas(loadCanvasRgba(file)));
    return { id, name };
  }),
};

// Face lines / Ageing
const agePart = {
  id: "age", name: "Face lines", group: "Tattoos & Marks", many: true, fades: true,
  layers: [{ id: "age-skin", name: "Skin", material: "skin" }],
  options: [{ id: "age-weathered", name: "Weathered" }],
};
put("age-weathered", "age-skin", encodeCanvas(loadCanvasRgba("age_weathered_painted")));

// Blush (soft radial-gradient alpha masks matching prototype coordinates)
const blushPart = {
  id: "blush", name: "Blush", group: "Makeup", canBeEmpty: true, fades: true,
  layers: [{ id: "blush-blush", name: "Blush", material: "makeup", list: "makeup", makeupMask: true, clipToHead: true, exclude: "lids-opening" }],
  options: [
    ["blush-cheeks", "Soft Cheeks", [[302, 412, 54, 44, 0, 0.90], [466, 412, 54, 44, 0, 0.90]]],
    ["blush-across-nose", "Across Nose", [[298, 404, 64, 40, 0, 0.88], [470, 404, 64, 40, 0, 0.88], [384, 398, 58, 28, 0, 0.72]]],
    ["blush-sculpted", "High Sculpted", [[282, 396, 56, 26, 0.46, 0.92], [486, 396, 56, 26, -0.46, 0.92]]],
  ].map(([id, name, blobs]) => {
    put(id, "blush-blush", makeSoftMaskPng(blobs));
    return { id, name };
  }),
};

// Face tattoos
const tattoosPart = {
  id: "tattoos", name: "Tattoos", group: "Tattoos & Marks", many: true,
  layers: [{ id: "tattoos-ink", name: "Ink", material: "ink" }],
  options: [
    ["tattoos-forehead", "Forehead rune", "tattoo_forehead", [384, 246, 56]],
    ["tattoos-moon", "Crescent moon", "tattoo_moon", [384, 250, 86]],
    ["tattoos-cheeks", "Cheek runes", "tattoo_cheeks", [384, 412, 232]],
    ["tattoos-chin", "Chin rune", "tattoo_chin", [384, 524, 22]],
  ].map(([id, name, file, at]) => {
    put(id, "tattoos-ink", encodeCanvas(loadCanvasRgba(file, { at })));
    return { id, name };
  }),
};

// Nose
const nosePart = {
  id: "nose", name: "Nose", group: "Face",
  layers: [{ id: "nose-shadow", name: "Shadow", material: "shadow" }],
  options: [
    ["nose-delicate", "Delicate", "nose_delicate", [384, 396, 84]],
    ["nose-strong", "Strong", "nose_strong", [384, 396, 94]],
    ["nose-broad", "Broad", "nose_broad", [384, 396, 92]],
    ["nose-aquiline", "Aquiline", "nose_aquiline", [384, 396, 80]],
  ].map(([id, name, file, at]) => {
    put(id, "nose-shadow", encodeCanvas(loadCanvasRgba(file, { at })));
    return { id, name };
  }),
};

// Facial hair
const beardPart = {
  id: "beard", name: "Facial hair", group: "Hair", canBeEmpty: true,
  layers: [{ id: "beard-hair", name: "Hair", material: "beard" }],
  options: [
    ["beard-short", "Short beard", "beard_short_painted"],
    ["beard-full", "Full beard", "beard_full_painted"],
  ].map(([id, name, file]) => {
    put(id, "beard-hair", encodeCanvas(loadCanvasRgba(file)));
    return { id, name };
  }),
};

/** The grey of the lower lip's highlight, next to the holes. */
const LIP_LIGHT = 205;

/** The lips without their outer two pixels: what the mask covers, and the holes it closes in. */
function lipInside(maskRgba) {
  const lips = new Uint8Array(SIDE * SIDE).fill(1);
  const open = [0];
  lips[0] = 0;
  while (open.length) {
    const i = open.pop(), x = i % SIDE;
    for (const j of [x > 0 ? i - 1 : -1, x < SIDE - 1 ? i + 1 : -1, i - SIDE, i + SIDE]) {
      if (j < 0 || j >= lips.length || !lips[j] || maskRgba[j * 4 + 3] > 140) continue;
      lips[j] = 0;
      open.push(j);
    }
  }
  return spread(lips, 2, false);
}

// Mouth + Satin Lipstick (mouth's sculpted grayscale shading masked by the feathered lipmask)
const mouthPart = {
  id: "mouth", name: "Mouth", group: "Face", fades: true,
  layers: [
    { id: "mouth-lips", name: "Lips", material: "lips" },
    { id: "mouth-lipstick", name: "Lipstick", material: "lipstick", list: "makeup" },
  ],
  options: [
    ["mouth-full", "Full neutral", "mouth_full", "mouth_full_lipmask", [384, 480, 128]],
    ["mouth-smile", "Gentle smile", "mouth_smile", "mouth_smile_lipmask", [384, 480, 132]],
    ["mouth-thin", "Thin serious", "mouth_thin", "mouth_thin_lipmask", [384, 480, 124]],
  ].map(([id, name, file, maskFile, at]) => {
    const mouthRgba = loadCanvasRgba(file, { at });
    const maskRgba = loadCanvasRgba(maskFile, { at });
    // The cut-out took the brightest part of the lower lip away with the background, in the mask too.
    // Inside the lips, well in from their edge, everything is solid; what is missing gets the highlight's own grey.
    const inside = lipInside(maskRgba);
    const lipRgba = Buffer.from(mouthRgba);
    for (let i = 0; i < lipRgba.length; i += 4) {
      const mA = mouthRgba[i + 3], kA = maskRgba[i + 3];
      const solid = inside[i / 4] ? 255 : kA > 140 ? kA : 0;
      if (mA < solid) {
        const fill = Math.round(LIP_LIGHT * (1 - mA / 255) + mouthRgba[i] * (mA / 255));
        for (const rgba of [mouthRgba, lipRgba]) {
          rgba[i] = rgba[i + 1] = rgba[i + 2] = fill;
          rgba[i + 3] = solid;
        }
      } else if (!inside[i / 4]) {
        lipRgba[i + 3] = Math.round((mA * kA) / 255);
      }
    }
    put(id, "mouth-lips", encodeCanvas(mouthRgba));
    put(id, "mouth-lipstick", encodeCanvas(lipRgba));
    return { id, name };
  }),
};

// Accessories (full RGBA)
const accessoriesPart = {
  id: "accessories", name: "Accessories", group: "Outfit", many: true,
  layers: [{ id: "accessories-colour", name: "Colour", material: "own", list: "accessories", keep: true }],
  options: [{ id: "accessories-earrings", name: "Drop earrings" }],
};
put("accessories-earrings", "accessories-colour", encodeCanvas(loadClean("earrings_painted"), { keep: true }));

// 6-Part Modular Eyes (group: "Eyes")
const whitesPart = {
  id: "whites", name: "Eyeball", group: "Eyes",
  layers: [{ id: "whites-white", name: "White", material: "whites", clip: "lids-opening" }],
  options: [{ id: "whites-globe", name: "Eyeball" }],
};
put("whites-globe", "whites-white", encodeCanvas(placeEyePairRgba(filePath("eyeball_globe"), { scale: 0.74, dy: -12, mirror: false })));

const irisPart = {
  id: "iris", name: "Iris", group: "Eyes",
  layers: [{ id: "iris-iris", name: "Iris", material: "eyes", clip: "lids-opening" }],
  options: [{ id: "iris-painted", name: "Painted" }],
};
put("iris-painted", "iris-iris", encodeCanvas(placeEyePairRgba(filePath("iris_color_painted"), { scale: 0.74, dy: -12, mirror: false })));

const { pupil: pupilRgba, shine: shineRgba } = splitIrisDetail("iris_detail_painted");
const pupilsPart = {
  id: "pupils", name: "Pupil", group: "Eyes",
  layers: [{ id: "pupils-pupil", name: "Pupil", material: "pupil", clip: "lids-opening" }],
  options: [{ id: "pupils-round", name: "Round" }],
};
put("pupils-round", "pupils-pupil", encodeCanvas(pupilRgba));

const shinePart = {
  id: "shine", name: "Eye shine", group: "Eyes", canBeEmpty: true,
  layers: [{ id: "shine-shine", name: "Shine", material: "plain", clip: "lids-opening" }],
  options: [{ id: "shine-spot", name: "Catchlight" }],
};
put("shine-spot", "shine-shine", encodeCanvas(shineRgba));

const eyesPart = {
  id: "eyes", name: "Eyelids", group: "Eyes",
  layers: [
    { id: "lids-opening", name: "Cutout", material: "plain", mask: true },
    { id: "eyes-lids", name: "Lids", material: "skin" },
  ],
  options: [
    ["eyes-almond", "Almond", "lid_p_almond"],
    ["eyes-hooded", "Hooded", "lid_p_hooded"],
    ["eyes-monolid", "Monolid", "lid_p_monolid"],
    ["eyes-sleepy", "Sleepy", "lid_p_asian_thin"],
  ].map(([id, name, base]) => {
    put(id, "lids-opening", encodeCanvas(placeEyePairRgba(filePath(`${base}_mask`), { mirror: true }), { whiteMask: true }));
    put(id, "eyes-lids", encodeCanvas(placeEyePairRgba(filePath(`${base}_lids`), { mirror: true })));
    return { id, name };
  }),
};

const eyeMakeupPart = {
  id: "eyemakeup", name: "Eye makeup", group: "Eyes", many: true, fades: true,
  layers: [{ id: "eyemakeup-makeup", name: "Makeup", material: "makeup", list: "makeup", makeupMask: true, exclude: "lids-opening" }],
  options: [{ id: "eyemakeup-smoky", name: "Smoky shadow" }],
};
put("eyemakeup-smoky", "eyemakeup-makeup", makeSoftMaskPng([
  [314, 332, 34, 15, 0.16, 0.85],
  [454, 332, 34, 15, -0.16, 0.85],
]));

const lashesPart = {
  id: "lashes", name: "Eyelashes", group: "Eyes", canBeEmpty: true,
  layers: [{ id: "lashes-lashes", name: "Lashes", material: "plain", snap: "lids-opening" }],
  // The painting sits along the Sleepy eye's top edge, 4 px lower than its file has it: carried from there to the other shapes.
  options: [{ id: "lashes-dramatic", name: "Dramatic", drawnOn: "eyes-sleepy" }],
};
put("lashes-dramatic", "lashes-lashes", encodeCanvas(placeEyePairRgba(filePath("lashes_dramatic"), { mirror: true, dy: 4 * (512 / EYE_SIZE) })));

// Eyebrows (median-calibrated levels to target 108)
const browsPart = {
  id: "brows", name: "Eyebrows", group: "Face",
  layers: [{ id: "brows-hair", name: "Brows", material: "brows" }],
  options: [
    ["brows-full", "Full natural", "brows_full_natural", [384, 304, 232]],
    ["brows-angular", "Strong angular", "brows_strong_angular", [384, 304, 232]],
    ["brows-bushy", "Bushy untamed", "brows_bushy_untamed", [384, 304, 232]],
    ["brows-straight", "Bold straight", "brows_bold_straight", [384, 304, 232]],
    ["brows-almond", "Tidy arched", "brows_almond", [384, 336, 224]],
    ["brows-soft", "Tidy soft", "brows_soft", [384, 336, 224]],
  ].map(([id, name, file, at]) => {
    const rgba = loadCanvasRgba(file, { at });
    put(id, "brows-hair", encodeCanvas(rgba));
    const lvl = browLevelsFor(rgba);
    if (lvl) levels[`${id}:brows-hair`] = lvl;
    return { id, name };
  }),
};

// Hair (all 7 split back/front pairs, warps with build)
const hairPart = {
  id: "hair", name: "Hair", group: "Hair", canBeEmpty: true,
  layers: [
    { id: "hair-back", name: "Back", material: "hair", warpsWithBuild: true },
    { id: "hair-front", name: "Front", material: "hair", warpsWithBuild: true },
  ],
  options: [
    ["hair-short", "Short messy", "hair_short_chroma_back", "hair_short_chroma_front"],
    ["hair-curls", "Short curls", "hair_curls_short_back", "hair_curls_short_front"],
    ["hair-undercut", "Shaved side", "hair_undercut_back", "hair_undercut_front"],
    ["hair-bob", "Blunt bob", "hair_blunt_bob_back", "hair_blunt_bob_front"],
    ["hair-bun", "Messy high bun", "hair_bun_chroma_back", "hair_bun_chroma_front"],
    ["hair-wavy", "Long wavy", "hair_wavy_chroma_back", "hair_wavy_chroma_front"],
    ["hair-braid", "Side braid", "hair_braid_back", "hair_braid_front"],
  ].map(([id, name, backFile, frontFile]) => {
    put(id, "hair-back", encodeCanvas(OUTLINED.includes(backFile) ? loadClean(backFile, { strands: true }) : loadCanvasRgba(backFile)));
    put(id, "hair-front", encodeCanvas(OUTLINED.includes(frontFile) ? loadClean(frontFile, { strands: true }) : loadCanvasRgba(frontFile)));
    return { id, name };
  }),
};

// Headwear
const headwearPart = {
  id: "headwear", name: "Headwear", group: "Hair", canBeEmpty: true,
  layers: [{ id: "headwear-colour", name: "Colour", material: "own", list: "headwear" }],
  options: [{ id: "headwear-headwrap", name: "Head wrap" }],
};
put("headwear-headwrap", "headwear-colour", encodeCanvas(loadCanvasRgba("headwear_headwrap")));

const parts = [
  bodyPart,
  bodyTattoosPart,
  clothesPart,
  earsPart,
  facePart,
  agePart,
  tattoosPart,
  nosePart,
  beardPart,
  mouthPart,
  accessoriesPart,
  whitesPart,
  irisPart,
  pupilsPart,
  shinePart,
  eyesPart,
  blushPart,
  eyeMakeupPart,
  lashesPart,
  browsPart,
  hairPart,
  headwearPart,
];

// Locked Body -> Clothes -> Head stack (back to front)
const stack = [
  "hair-back",
  "body-skin",
  "bodytattoos-ink",
  "clothes-colour",
  "ears-skin",
  "face-skin",
  "age-skin",
  "tattoos-ink",
  "nose-shadow",
  "beard-hair",
  "mouth-lips",
  "mouth-lipstick",
  "accessories-colour",
  "whites-white",
  "iris-iris",
  "pupils-pupil",
  "shine-shine",
  "lids-opening",
  "eyes-lids",
  "blush-blush",
  "eyemakeup-makeup",
  "lashes-lashes",
  "brows-hair",
  "hair-front",
  "headwear-colour",
];

// Integrity checks: no missing or orphan pictures, exact stack coverage.
const allLayerIds = parts.flatMap((p) => p.layers.map((l) => l.id));
const missingInStack = allLayerIds.filter((id) => !stack.includes(id));
const extraInStack = stack.filter((id) => !allLayerIds.includes(id));
if (missingInStack.length || extraInStack.length) {
  throw new Error(`Stack mismatch — missing: [${missingInStack}], extra: [${extraInStack}]`);
}
const expectedKeys = parts.flatMap((p) => p.options.flatMap((o) => p.layers.map((l) => `${o.id}:${l.id}`)));
const missingPics = expectedKeys.filter((k) => !pictures[k]);
const orphanPics = Object.keys(pictures).filter((k) => !expectedKeys.includes(k));
if (missingPics.length || orphanPics.length) {
  throw new Error(`Picture mismatch — missing: [${missingPics}], orphan: [${orphanPics}]`);
}

const doc = {
  format: FORMAT,
  name: "Ready-made faces",
  width: SIDE,
  height: SIDE,
  tones: TONES,
  lists: LISTS,
  materials: MATERIALS,
  blends: [{ id: "tattoo", name: "Tattoo", blend: "skin-ink", opacity: 1 }],
  parts,
  folders: [...["Hair", "Face", "Eyes", "Makeup", "Outfit", "Tattoos & Marks"].map((name) => ({ name })), { name: "Base", keep: true }],
  stack,
  partId: "face",
  layerId: "face-skin",
  buildBand: { start: 485 / SIDE, end: 635 / SIDE },
  levels,
  saved: [],
  character: {
    toneId: "medium",
    hair: "hair-9e4324",
    eyes: "eyes-3c8c5c",
    colours: {
      "whites-white": "eyeball-ece6e0",
      "pupils-pupil": "pupil-120e12",
      "headwear-colour": "headwear-5a3d66",
      "blush-blush": "makeup-a65152",
      "mouth-lipstick": "makeup-591a26",
      "eyemakeup-makeup": "makeup-8c2f39",
    },
    fades: {
      age: 0.88,
      blush: 0.35,
      mouth: 0,
      eyemakeup: 0.5,
    },
    picks: {
      body: "body-base",
      bodytattoos: [],
      clothes: "clothes-constable",
      ears: "ears-human",
      face: "face-oval",
      age: [],
      blush: null,
      tattoos: [],
      nose: "nose-delicate",
      beard: null,
      mouth: "mouth-full",
      accessories: [],
      whites: "whites-globe",
      iris: "iris-painted",
      pupils: "pupils-round",
      shine: "shine-spot",
      eyes: "eyes-almond",
      eyemakeup: [],
      lashes: null,
      brows: "brows-full",
      hair: "hair-wavy",
      headwear: null,
    },
  },
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ kit: FORMAT, doc, pictures }));
console.log(`Wrote ${out} (${expectedKeys.length} pictures, ${parts.length} parts, ${stack.length} layers)`);
