/**
 * Makes the ready-made kit the app offers (public/kits/starter.kit.json) from a folder of grey layer PNGs.
 *   node scripts/make-starter.mjs <folder with the layers> [file to write]
 * Needs ImageMagick 7 (`magick`) and Python 3 with numpy. Run it again when the drawings change.
 * Three steps: the first faces (here, in PARTS), then the eyes in slots and what was added since
 * (starter/build.py), then the clean eyeball (starter/globe.py).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = process.argv[2];
if (!folder) { console.error("Which folder are the layers in?"); process.exit(1); }
const SIDE = 768;
const magick = (args, input) => execFileSync("magick", args, { input, maxBuffer: 1 << 28 });

/** Where a drawing smaller than the canvas goes: its middle and how wide it is. */
const eyes = [384, 336, 224], nose = (w) => [384, 396, w], mouth = (w) => [384, 480, w];
/** `files`: one per layer. `clean`: take off the dummy head's outline that was left round it, all but this many pixels from the drawing (room for loose strands). */
const PARTS = [
  { id: "face", name: "Face", layers: [["skin", "Skin", "skin"]], options: [
    { id: "oval", name: "Soft oval", files: ["face_oval"] },
    { id: "angular", name: "Angular", files: ["face_angular"] },
    { id: "round", name: "Soft round", files: ["face_round"] },
  ] },
  // The eyeball is always there and shared; an eye shape is the lids over it, lashes and all, their opening left clear.
  { id: "eyeball", name: "Eyeball", layers: [["whites", "Whites", "plain"], ["iris", "Iris", "eyes"]], options: [
    { id: "painted", name: "Eyeball", files: ["eyeball-whites", "eyeball-iris"], at: eyes },
  ] },
  { id: "eyes", name: "Eyes", layers: [["lids", "Lids", "skin"]], options: [
    { id: "almond", name: "Almond", files: ["lids-almond"], at: eyes },
    { id: "soft", name: "Soft round", files: ["lids-soft"], at: eyes },
    { id: "sharp", name: "Sharp fox", files: ["lids-sharp"], at: eyes },
    { id: "monolid", name: "Monolid", files: ["lids-monolid"], at: eyes },
  ] },
  { id: "brows", name: "Eyebrows", layers: [["hair", "Brows", "brows"]], options: [
    { id: "arched", name: "Arched", files: ["brows_almond"], at: eyes },
    { id: "curved", name: "Soft curved", files: ["brows_soft"], at: eyes },
    { id: "intense", name: "Straight intense", files: ["brows_sharp"], at: eyes },
    { id: "straight", name: "Straight soft", files: ["brows_monolid"], at: eyes },
  ] },
  { id: "nose", name: "Nose", layers: [["shadow", "Shadow", "shadow"]], options: [
    { id: "delicate", name: "Delicate", files: ["nose_delicate"], at: nose(84) },
    { id: "strong", name: "Strong", files: ["nose_strong"], at: nose(94) },
    { id: "broad", name: "Broad", files: ["nose_broad"], at: nose(92) },
    { id: "aquiline", name: "Aquiline", files: ["nose_aquiline"], at: nose(80) },
  ] },
  { id: "mouth", name: "Mouth", layers: [["lips", "Lips", "lips"]], options: [
    { id: "full", name: "Full neutral", files: ["mouth_full"], at: mouth(128) },
    { id: "smile", name: "Gentle smile", files: ["mouth_smile"], at: mouth(132) },
    { id: "thin", name: "Thin serious", files: ["mouth_thin"], at: mouth(124) },
  ] },
  { id: "beard", name: "Facial hair", canBeEmpty: true, layers: [["hair", "Hair", "hair"]], options: [
    { id: "short", name: "Short beard", files: ["beard_short_painted"], clean: 3 },
  ] },
  { id: "tattoos", name: "Tattoos", many: true, layers: [["ink", "Ink", "ink"]], options: [
    { id: "forehead", name: "Forehead rune", files: ["tattoo_forehead"], at: [384, 246, 56] },
    { id: "moon", name: "Crescent moon", files: ["tattoo_moon"], at: [384, 250, 86] },
    { id: "cheeks", name: "Cheek runes", files: ["tattoo_cheeks"], at: [384, 412, 232] },
    { id: "chin", name: "Chin rune", files: ["tattoo_chin"], at: [384, 524, 22] },
  ] },
  { id: "hair", name: "Hair", canBeEmpty: true, layers: [["back", "Back", "hair"], ["front", "Front", "hair"]], options: [
    { id: "short", name: "Short messy", files: ["hair_short_chroma_back", "hair_short_chroma_front"], clean: 12 },
    { id: "bun", name: "Messy high bun", files: ["hair_bun_chroma_back", "hair_bun_chroma_front"], clean: 12 },
    { id: "wavy", name: "Long wavy", files: ["hair_wavy_chroma_back", "hair_wavy_chroma_front"], clean: 12 },
    { id: "braid", name: "Side braid", files: ["hair_braid_back", "hair_braid_front"], clean: 12 },
  ] },
  // Drawn in colour: kept as grey around the shade the picked colour sits at.
  { id: "accessories", name: "Accessories", many: true, layers: [["colour", "Colour", "own", "#c9803a"]], options: [
    { id: "earrings", name: "Drop earrings", files: ["earrings_painted"], middle: 0.54, clean: 3 },
  ] },
];
/** Every layer, back to front. */
const STACK = ["hair-back", "face-skin", "tattoos-ink", "nose-shadow", "beard-hair", "mouth-lips", "accessories-colour", "eyeball-whites", "eyeball-iris", "eyes-lids", "brows-hair", "hair-front"];

/** Spreads (or, `grow` false, shrinks) a mask by `r` pixels, in a square. */
function spread(mask, r, grow) {
  const pass = (from, step, line) => {
    const out = new Uint8Array(from.length);
    for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) {
      let hit = !grow;
      for (let d = -r; d <= r; d++) {
        const on = b + d >= 0 && b + d < SIDE && from[a * line + (b + d) * step];
        if (grow ? on : !on) { hit = grow; break; }
      }
      out[a * line + b * step] = hit ? 1 : 0;
    }
    return out;
  };
  return pass(pass(mask, 1, SIDE), SIDE, 1);
}

// ----- the painted eyes, each one piece, taken apart into one eyeball and four pairs of lids -----
const EW = 896, EH = 420, MID = EW / 2;
/** The skin's own grey, for the lid where it covers the eyeball. */
const SKIN = Math.round(0.875 * 255);
/** Irises measured by eye, where the lower lashes hide the ring: middle and radius, left and right. */
const MEASURED = { sharp: [[210, 256, 53.5], [686, 256, 54]] };
const SHAPES = ["almond", "soft", "sharp", "monolid"], WIDEST = "soft";
function readEyes(name) {
  const px = magick([join(folder, `eyes_only_${name}_base.png`), "-resize", `${EW}x`, "-background", "none", "-gravity", "center", "-extent", `${EW}x${EH}`, "-depth", "8", "rgba:-"]);
  const grey = (x, y) => (x < 0 || y < 0 || x >= EW || y >= EH || px[(y * EW + x) * 4 + 3] < 128 ? -1 : px[(y * EW + x) * 4]);
  const sides = [0, 1].map((side) => {
    const from = side * MID, to = from + MID;
    // The iris: from about where it is in all four shapes, fitted to its dark ring.
    let cx = side ? 687 : 208, cy = 254, r = 0;
    // How far the dark ring at the iris's edge reaches, going (dx, dy) from the middle.
    const ring = (dx, dy) => {
      let at = 40;
      for (let d = 40; d < 68; d++) if (grey(cx + dx * d, cy + dy * d) < grey(cx + dx * at, cy + dy * at)) at = d;
      while (at < 75 && grey(cx + dx * at, cy + dy * at) < 140) at++;
      return at;
    };
    if (MEASURED[name]) [cx, cy, r] = MEASURED[name][side];
    else for (let k = 0; k < 4; k++) {
      const l = ring(-1, 0), q = ring(1, 0), d = ring(0, 1);
      r = (l + q) / 2; cx = Math.round(cx + (q - l) / 2); cy = Math.round(cy + d - r);
    }
    // Column by column: up to the dark lash line, down to where the white ends.
    const tops = [], ends = [];
    for (let x = from; x < to; x++) {
      const dx = x - cx, inIris = Math.abs(dx) < r;
      let y0 = -1;
      if (inIris) y0 = cy;
      else { let best = 150; for (let y = cy - 60; y < cy + 90; y++) if (grey(x, y) > best) { best = grey(x, y); y0 = y; } }
      if (y0 < 0) { tops.push(NaN); ends.push(NaN); continue; }
      let t = y0, e = y0;
      if (inIris) {
        t = Math.round(cy - Math.min(r, 26));
        while (t > cy - 90 && grey(x, t) > 36) t--;
        e = Math.round(cy + Math.sqrt(r * r - dx * dx));
        // The white showing under the iris, if there is any, belongs to the opening too.
        let white = e;
        for (let y = e - 3; y < e + 14; y++) if (grey(x, y) > grey(x, white)) white = y;
        const least = grey(x, white) * 0.87;
        if (grey(x, white) > 200) { e = white; while (grey(x, e) > least) e++; }
      } else {
        while (grey(x, t) > 60) t--;
        { const white = grey(x, y0) * 0.87; while (grey(x, e) > white) e++; }
      }
      tops.push(t + 1); ends.push(e - 1);
    }
    // Only the run of columns round the iris, its edges evened out.
    let a = cx - from, b = a;
    while (a > 0 && !Number.isNaN(tops[a - 1])) a--;
    while (b < MID - 1 && !Number.isNaN(tops[b + 1])) b++;
    const even = (list) => list.map((_, i) => { const w = list.slice(Math.max(a, i - 9), Math.min(b, i + 9) + 1).filter((v) => !Number.isNaN(v)).sort((p, q) => p - q); return w[w.length >> 1]; });
    const T = even(tops), E = even(ends), open = new Uint8Array(EW * EH);
    for (let i = a; i <= b; i++) for (let y = T[i]; y <= E[i]; y++) open[y * EW + from + i] = 1;
    return { cx, cy, r, open };
  });
  return { px, sides };
}
function makeEyes() {
  const all = Object.fromEntries(SHAPES.map((s) => [s, readEyes(s)])), wide = all[WIDEST], out = {};
  const blank = () => Buffer.alloc(EW * EH * 4);
  const set = (to, i, g, a) => { to[i * 4] = to[i * 4 + 1] = to[i * 4 + 2] = g; to[i * 4 + 3] = a; };
  const whites = blank(), iris = blank(), ball = new Uint8Array(EW * EH), PAD = 20;
  for (const { cx, cy, r, open } of wide.sides) for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
    const i = y * EW + x;
    if (open[i]) { set(whites, i, wide.px[i * 4], 255); ball[i] = 1; }
    else {
      // A little past the opening, in the colour of the nearest painted pixel, so no lid leaves a gap.
      let best = PAD * PAD + 1, g = -1;
      if (Math.abs(x - cx) < 170 && Math.abs(y - cy) < 110) for (let dy = -PAD; dy <= PAD; dy++) for (let dx = -PAD; dx <= PAD; dx++) {
        const d = dx * dx + dy * dy, j = i + dy * EW + dx;
        if (d < best && open[j] && (y < cy || Math.hypot(x + dx - cx, y + dy - cy) > r + 2)) { best = d; g = wide.px[j * 4]; }
      }
      if (g >= 0) { set(whites, i, g, 255); ball[i] = 1; }
    }
    const edge = r - Math.hypot(x - cx, y - cy);
    // The pupil is left out of the iris: the eyeball's own black one shows through, whatever the eye colour.
    const g = whites[i * 4], coloured = edge > r * 0.45 ? Math.min(1, Math.max(0, (g - 32) / 28)) : 1;
    if (ball[i] && edge > -1) set(iris, i, g, Math.round(255 * coloured * Math.min(1, (edge + 1) / 2)));
  }
  out["eyeball-whites"] = whites; out["eyeball-iris"] = iris;
  for (const s of SHAPES) {
    const lids = blank();
    all[s].sides.forEach(({ cx, cy, open }, side) => {
      // Moved so its iris would sit on the shared one.
      const dx = wide.sides[side].cx - cx, dy = wide.sides[side].cy - cy;
      for (let y = 0; y < EH; y++) for (let x = side * MID; x < (side + 1) * MID; x++) {
        const sx = x - dx, sy = y - dy, i = y * EW + x, j = sy * EW + sx;
        const inside = sx >= side * MID && sx < (side + 1) * MID && sy >= 0 && sy < EH;
        if (inside && open[j]) continue;
        const a = inside ? all[s].px[j * 4 + 3] / 255 : 0, g = inside ? all[s].px[j * 4] : 0;
        // Where the eyeball is under it the lid is solid skin; past that, only what was painted.
        let under = 0;
        if (ball[i]) under = 1;
        else for (let k = 1; k <= 8 && !under; k++) if (ball[i - k] || ball[i + k] || ball[i - k * EW] || ball[i + k * EW]) under = 1 - Math.max(0, k - 3) / 6;
        const alpha = a + under * (1 - a);
        if (alpha > 0) set(lids, i, Math.round((g * a + SKIN * under * (1 - a)) / alpha), Math.round(alpha * 255));
      }
    });
    out[`lids-${s}`] = lids;
    console.log(s, all[s].sides.map(({ cx, cy, r }) => `iris at ${cx},${cy} r ${r}`).join("; "));
  }
  return Object.fromEntries(Object.entries(out).map(([k, px]) => [k, magick(["-size", `${EW}x${EH}`, "-depth", "8", "rgba:-", "png:-"], px)]));
}
const MADE = makeEyes();

function picture(file, { at, clean, middle }) {
  const made = MADE[file], path = made ? "png:-" : join(folder, `${file}.png`);
  let args = [path];
  if (at) {
    const [w, h] = magick(["identify", "-format", "%w %h", path], made).toString().split(" ").map(Number);
    args = [path, "-virtual-pixel", "transparent", "-define", `distort:viewport=${SIDE}x${SIDE}+0+0`, "-distort", "SRT", `${w / 2},${h / 2} ${at[2] / w} 0 ${at[0]},${at[1]}`, "+repage"];
  }
  const px = magick([...args, "-depth", "8", "rgba:-"], made);
  if (px.length !== SIDE * SIDE * 4) throw new Error(`${file} is not ${SIDE} × ${SIDE}`);
  let sum = 0, weight = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    px[i] = px[i + 1] = px[i + 2] = g;
    sum += g * px[i + 3]; weight += px[i + 3];
  }
  if (middle) {
    const by = (middle * 255) / (sum / weight);
    for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = Math.min(255, Math.round(px[i] * by));
  }
  if (clean) {
    // The outline is a line a pixel or two wide: only what is near something thicker stays.
    const solid = new Uint8Array(SIDE * SIDE);
    for (let i = 0; i < solid.length; i++) solid[i] = px[i * 4 + 3] > 90 ? 1 : 0;
    const near = spread(spread(solid, 2, false), clean, true);
    let gone = 0;
    for (let i = 0; i < near.length; i++) if (!near[i] && px[i * 4 + 3]) { px[i * 4 + 3] = 0; gone++; }
    console.log(`${file}: ${gone} stray pixels taken off`);
  }
  for (let i = 0; i < px.length; i += 4) if (!px[i + 3]) px[i] = px[i + 1] = px[i + 2] = 0;
  return magick(["-size", `${SIDE}x${SIDE}`, "-depth", "8", "rgba:-", "-strip", "-define", "png:compression-level=9", "-define", "png:color-type=4", "png:-"], px);
}

const pictures = {};
const parts = PARTS.map(({ layers, options, ...part }) => {
  const made = layers.map(([id, name, material, colour]) => ({ id: `${part.id}-${id}`, name, material, ...(colour ? { colour } : {}) }));
  return {
    ...part,
    layers: made,
    options: options.map((o) => {
      const id = `${part.id}-${o.id}`;
      o.files.forEach((file, i) => { pictures[`${id}:${made[i].id}`] = `data:image/png;base64,${picture(file, o).toString("base64")}`; });
      return { id, name: o.name };
    }),
  };
});
const doc = {
  name: "Ready-made faces", width: SIDE, height: SIDE,
  tones: [["pale", "Pale", "#f4d8c8"], ["medium", "Medium", "#c89068"], ["deep", "Deep", "#45271b"], ["green", "Green", "#7ea38e"]].map(([id, name, colour]) => ({ id, name, colour })),
  parts, stack: STACK, partId: "face", layerId: "face-skin", compare: "face", saved: [],
  character: { toneId: "medium", hair: "#9e4324", eyes: "#3c8c5c", picks: { hair: "hair-wavy", beard: null, tattoos: [], accessories: [] } },
};
const work = mkdtempSync(join(tmpdir(), "starter-"));
writeFileSync(join(work, "1.json"), JSON.stringify({ kit: 2, size: SIDE, doc, pictures }));
for (const step of ["build", "globe"]) execFileSync("python3", [fileURLToPath(new URL(`starter/${step}.py`, import.meta.url)), folder, work], { stdio: "inherit" });
// `out`: somewhere else than the app's own, to look at first.
const out = process.argv[3] ?? fileURLToPath(new URL("../public/kits/starter.kit.json", import.meta.url));
mkdirSync(join(out, ".."), { recursive: true });
// The colour lists, materials and who the character is: kept beside the steps, as the app stores them.
const { layerLists, ...own } = JSON.parse(readFileSync(new URL("starter/kit.json", import.meta.url), "utf8")), made = JSON.parse(readFileSync(join(work, "3.json"), "utf8"));
for (const l of made.doc.parts.flatMap((p) => p.layers)) { delete l.colour; if (layerLists[l.id]) l.list = layerLists[l.id]; }
writeFileSync(out, JSON.stringify({ kit: own.format, doc: { ...made.doc, ...own }, pictures: made.pictures }));
console.log(out);
