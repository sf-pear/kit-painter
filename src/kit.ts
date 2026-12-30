import { blendOf, DEFAULT_MATERIALS, GREY, hexRgb, isKept, readMaterials, type Palette } from "./paint/ramp";
import { isBlend, skinLuminance, type Blend } from "./paint/blend";
import type { MappedLayer, Snap } from "./paint/tone-map";
import { levelledRamp, readLevels, type Levels } from "./paint/levels";
import { readGuide, type Guide } from "./guide";
import type { Cast } from "./people";
import { SKIN, axesOf, canLock, colourOf, layerRamp, listFor, materialOf, paletteFor } from "./lists";

export { hasOwnColour, materialOf } from "./lists";

/**
 * A kit, shaped like Pixel Forge's: **parts** (Face, Eyes, Hair…), each with several **options** (every face,
 * every hairstyle) drawn full-canvas so they all stack at 0,0. New here: a part is drawn on one or more **layers**
 * (Hair: back, front), each with a palette (what its grey means, and its colours: skin, hair, ink…),
 * and the layers of all parts are stacked in one order, so a hair's back can sit behind the face. No React here.
 */
/** `palette`: the id of one of the kit's palettes, which says what its grey means and which colours it can have. */
export type Layer = {
  /** A part groups surfaces for editing. Its position comes solely from the global stack. */
  partId?: string | undefined;
  /** The options that have this layer, by id (a coat's buttons). Absent: every option has it. */
  only?: string[] | undefined;
  /** A switch: the player can turn it off (untidy hairs on an eyebrow). Absent: it always shows. */
  optional?: true | undefined;
  id: string;
  name: string;
  palette: string;
  /** Its pictures keep their own colours; absent: they are grey and coloured by the material. */
  keep?: true | undefined;
  /** With `keep`: the id of one of the kit's blends, how it sits on what is under it; absent: it covers it. */
  blendId?: string | undefined;
  /** An opening: never shown itself, it cuts the layers clipped to it to where it is painted. */
  mask?: true | undefined;
  /** The id of the cutout that cuts it (shows only inside). */
  clip?: string | undefined;
  /** The id of the cutout that punches a hole in it (shows only outside, e.g. makeup never paints over the eyeball). */
  exclude?: string | undefined;
  /** The id of the opening this layer follows (eyelashes): drawn on one eye shape, it is carried to whichever is worn. */
  snap?: string | undefined;
  /** Tapered horizontal neck/shoulder warp follows the character's Build slider. */
  warpsWithBuild?: true | undefined;
  /** Soft-painted makeup mask (blush, eye makeup, lipstick): coverage in alpha, tinted with a makeup colour. */
  makeupMask?: true | undefined;
  /** Clipped to the active Head/Face silhouette (e.g. blush never bleeds outside the jaw). */
  clipToHead?: true | undefined;
};
/** `drawnOn`: for a layer that snaps, the option of the opening's part (the eye shape) it was drawn on; absent: that part's first. */
export type Option = { id: string; name: string; drawnOn?: string | undefined };
/** `many`: several of its options can be worn at once (tattoos, accessories, face lines). */
export type Part = {
  components?: { id: string; name: string }[] | undefined;
  optionName?: string | undefined;
  /** Empty layer palette IDs inherit the feature's palette. */
  palette?: string | undefined;
  id: string; name: string; layers: Layer[]; options: Option[]; canBeEmpty?: boolean | undefined; many?: boolean | undefined; /** The heading it is listed under, with others of the same. */ group?: string | undefined; /** How strongly it shows is set per character (ageing, freckles). */ fades?: boolean | undefined; /** Stays showing while something else is shown alone, as a folder kept showing does. */ keep?: true | undefined; /** The slots shown with it when only it shows, by id (for eye makeup: the eyes). */ with?: string[] | undefined };
/** One character: which option each part shows (null: left off; absent: its first; a list for a part worn several at once, absent: none), and the ids of its colours: by the palette they are in, or by the layer where every layer has its own. */
export type Character = { links?: string[][]; picks: Record<string, string | null | string[]>; /** How strongly a part that fades shows, 0–1, by the part's id; absent: fully. */ fades?: Record<string, number> | undefined; /** Clamped neck/shoulder build percentage (-12 to +18); absent: 0. */ build?: number | undefined; /** What the character is called, once it has a name. */ name?: string | undefined; /** The colour of a layer that has its own (a top, a hat), by the layer's id; absent: the first of its list. */ colours?: Record<string, string> | undefined; /** The switches turned off, by layer id. */ off?: string[] | undefined };
export type Saved = Character & { id: string; name: string };
/** Normalized vertical band (0–1 from top) where the Build neck/shoulder warp ramps from 0 to full. */
export type BuildBand = { start: number; end: number };
export const MIN_BUILD = -12, MAX_BUILD = 18;
export const DEFAULT_BUILD_BAND: BuildBand = { start: 485 / 768, end: 635 / 768 };
export const clampBuild = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(MAX_BUILD, Math.max(MIN_BUILD, n)) : 0;
};
/** A kit kept in this browser, as the list of kits shows it. */
export type KitEntry = { id: string; name: string; width: number; height: number };
/** The number of what a kit stores (docs/kit-format.md). */
export const FORMAT = 1;
/** A named way for a layer that keeps its colours to sit on what is under it: tuned once, used by any layer. */
export type BlendPreset = { id: string; name: string; blend: Blend; /** How solid, 0–1. */ opacity: number };
/** What a kit starts with: ink that settles into the skin, pale or dark. */
export const START_BLENDS: readonly BlendPreset[] = [{ id: "tattoo", name: "Tattoo", blend: "skin-ink", opacity: 1 }];
/** What is stored beside the fields this app knows: kept as it is, for the app that knows it. */
const others = (v: object, known: readonly string[]): object => Object.fromEntries(Object.entries(v).filter(([k]) => !known.includes(k)));
const CHARACTER_FIELDS = ["links", "picks", "fades", "build", "name", "colours", "off", "id"];
const DOC_FIELDS = ["buildOrder", "format", "name", "width", "height", "palettes", "blends", "parts", "folders", "stack", "partId", "layerId", "character", "levels", "imports", "guide", "buildBand", "saved", "cast"];
/** `keep`: its slots stay showing while something else is shown alone. */
export type Folder = { name: string; keep?: true | undefined };
export type Doc = {
  format: typeof FORMAT;
  /** What the kit is called; empty until it has a name. */
  name: string;
  /** Every drawing's size in pixels: square for a bust, tall for a whole body. */
  width: number;
  height: number;
  /** How each kind of layer is coloured, and the colours it can have: data, so a kit carries its own look. */
  palettes: Palette[];
  /** The named blends its layers that keep their colours can sit with. */
  blends: BlendPreset[];
  parts: Part[];
  /** The folders its slots are listed in, in that order; a slot says which by name. One can be empty. */
  folders: Folder[];
  /** The folders in the order Build lists them: the order things are chosen in, by name. Absent, or for a folder not named: the ones kept showing first, then the rest as listed. */
  buildOrder?: string[] | undefined;
  /** Every layer's id, back to front. */
  stack: string[];
  partId: string;
  optionId?: string | undefined;
  layerId: string;
  /** The character on the canvas. */
  character: Character;
  /** The test characters shown while drawing; absent until they are first rolled. */
  cast?: Cast | undefined;
  /** Characters kept in Build. */
  saved: Saved[];
  /** Levels by drawing (its pictureKey), where they aren't as drawn. */
  levels?: Record<string, Levels> | undefined;
  /** Where image files went when they were imported, by path: dropped again, they update the same drawings. */
  imports?: Record<string, { optionId: string; layerId: string }> | undefined;
  /** The drawing guide over the canvas, once one has been chosen. */
  guide?: Guide | undefined;
  /** Vertical band where the Build neck/shoulder warp ramps in (normalized 0–1 from top). */
  buildBand?: BuildBand | undefined;
};

type UsualLayer = { name: string; palette: string; back?: true; mask?: true; clipped?: true; excluded?: true; snapped?: true; warpsWithBuild?: true; makeupMask?: true; clipToHead?: true; keep?: true; blendId?: string };
/** The parts offered by name, with the layers a new one starts with (`back`: stacked behind everything). */
export type UsualPart = { name: string; /** One of its options, in words: "New <one>". */ one: string; canBeEmpty?: true; many?: true; group?: string; fades?: true; /** `clipped`: cut by the opening of its group. */ layers: readonly UsualLayer[] };
export const USUAL_PARTS: readonly UsualPart[] = [
  { name: "Body", one: "body", group: "Base", layers: [{ name: "Skin", palette: "skin", warpsWithBuild: true }] },
  { name: "Body tattoos", one: "body tattoo", group: "Tattoos & Marks", many: true, layers: [{ name: "Ink", palette: "ink", keep: true, blendId: "tattoo", warpsWithBuild: true }] },
  { name: "Shoes", one: "shoes", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", palette: "own" }] },
  { name: "Bottoms", one: "bottom", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", palette: "own" }] },
  { name: "Tops", one: "top", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", palette: "own", warpsWithBuild: true }] },
  { name: "Clothes", one: "clothes", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", palette: "own", warpsWithBuild: true }] },
  { name: "Ears", one: "ears", group: "Base", layers: [{ name: "Skin", palette: "skin" }] },
  { name: "Face", one: "face shape", group: "Base", layers: [{ name: "Skin", palette: "skin" }] },
  { name: "Face lines", one: "face line", group: "Tattoos & Marks", many: true, fades: true, layers: [{ name: "Skin", palette: "skin" }] },
  { name: "Freckles and marks", one: "mark", group: "Tattoos & Marks", many: true, fades: true, layers: [{ name: "Shadow", palette: "shadow" }] },
  { name: "Tattoos", one: "tattoo", group: "Tattoos & Marks", many: true, layers: [{ name: "Ink", palette: "ink" }] },
  { name: "Nose", one: "nose", group: "Face", layers: [{ name: "Shadow", palette: "shadow" }] },
  { name: "Facial hair", one: "facial hair", group: "Hair", canBeEmpty: true, layers: [{ name: "Hair", palette: "beard" }] },
  { name: "Mouth", one: "mouth", group: "Face", fades: true, layers: [{ name: "Lips", palette: "lips" }, { name: "Lipstick", palette: "lipstick" }] },
  { name: "Accessories", one: "accessory", group: "Outfit", many: true, layers: [{ name: "Colour", palette: "accessories" }] },
  // White, iris, pupil and shine are drawn whole; the cutout of the eyelids cuts them, so any goes with any eye shape.
  { name: "Eyeball", one: "eyeball", group: "Eyes", layers: [{ name: "White", palette: "whites", clipped: true }] },
  { name: "Iris", one: "iris", group: "Eyes", layers: [{ name: "Iris", palette: "eyes", clipped: true }] },
  { name: "Pupil", one: "pupil", group: "Eyes", layers: [{ name: "Pupil", palette: "pupil", clipped: true }] },
  { name: "Eye shine", one: "shine", group: "Eyes", canBeEmpty: true, layers: [{ name: "Shine", palette: "plain", clipped: true }] },
  { name: "Eyelids", one: "eye shape", group: "Eyes", layers: [{ name: "Cutout", palette: "plain", mask: true }, { name: "Lids", palette: "skin" }] },
  { name: "Blush", one: "blush", group: "Makeup", canBeEmpty: true, fades: true, layers: [{ name: "Blush", palette: "makeup", makeupMask: true, clipToHead: true, excluded: true }] },
  { name: "Eye makeup", one: "eye makeup", group: "Eyes", many: true, fades: true, layers: [{ name: "Makeup", palette: "makeup", makeupMask: true, excluded: true }] },
  { name: "Eyelashes", one: "eyelashes", group: "Eyes", canBeEmpty: true, layers: [{ name: "Lashes", palette: "ink", snapped: true }] },
  { name: "Eyebrows", one: "eyebrows", group: "Face", layers: [{ name: "Brows", palette: "brows" }] },
  { name: "Makeup", one: "makeup", group: "Makeup", many: true, fades: true, layers: [{ name: "Colour", palette: "makeup", makeupMask: true }] },
  { name: "Hair", one: "hairstyle", group: "Hair", canBeEmpty: true, layers: [{ name: "Back", palette: "hair", back: true, warpsWithBuild: true }, { name: "Front", palette: "hair", warpsWithBuild: true }] },
  { name: "Headwear", one: "headwear", group: "Hair", canBeEmpty: true, layers: [{ name: "Colour", palette: "headwear" }] },
];
/** What one option of a part is called: "face shape", "tattoo"; a part of your own, its name. */
export const oneOf = (part: Part): string => part.optionName ?? part.name.trim().toLowerCase();

/** A part of your own: its name and the three things asked about it. */
export type OwnPart = { name: string; palette: string; many: boolean; canBeEmpty: boolean; group?: string };

/** A new part with one empty option, and where its layers go in the stack: a usual one by name, or one of your own. */
export function newPart(doc: Doc, name: string, own?: OwnPart): Doc {
  const usual = own ? undefined : USUAL_PARTS.find((u) => u.name === name);
  const layers: readonly UsualLayer[] = usual?.layers ?? [{ name: own?.palette === "" ? "Layer 1" : MATERIAL_LAYER[own?.palette ?? "plain"] ?? "Colour", palette: own?.palette ?? "plain" }];
  const drawn = layers.map((l) => ({ ...l, id: crypto.randomUUID() }));
  // The cutout its group has already (or the first cutout in the kit for cross-group layers like Blush/Eyelashes), or the one it brings.
  const opening = doc.parts.filter((p) => usual?.group && p.group === usual.group).flatMap((p) => p.layers).find((l) => l.mask)
    ?? doc.parts.flatMap((p) => p.layers).find((l) => l.mask);
  const brings = drawn.find((l) => l.mask);
  const others = !brings ? doc.parts : doc.parts.map((p) => {
    const was = USUAL_PARTS.find((u) => u.one === p.optionName);
    const sameGroup = !!p.group && p.group === usual?.group;
    return was ? {
      ...p,
      layers: p.layers.map((l) => ({
        ...l,
        ...(sameGroup && !l.clip && was.layers.some((u) => u.clipped && u.name === l.name) ? { clip: brings.id } : {}),
        ...(!l.snap && was.layers.some((u) => u.snapped && u.name === l.name) ? { snap: brings.id } : {}),
        ...(!l.exclude && was.layers.some((u) => u.excluded && u.name === l.name) ? { exclude: brings.id } : {}),
      })),
    } : p;
  });
  const component = { id: crypto.randomUUID(), name: "Part 1" };
  const part: Part = {
    components: [component],
    optionName: usual?.one,
    id: crypto.randomUUID(),
    name,
    canBeEmpty: usual?.canBeEmpty ?? (own?.canBeEmpty || undefined),
    many: usual?.many ?? (own?.many || undefined),
    group: usual?.group ?? (own?.group?.trim() || undefined),
    fades: usual?.fades,
    layers: drawn.map(({ id, name: n, palette, mask, clipped, excluded, snapped, warpsWithBuild, makeupMask, clipToHead, keep, blendId }) => ({
      id,
      name: n,
      partId: component.id,
      palette,
      ...(mask ? { mask } : {}),
      ...(clipped && opening ? { clip: opening.id } : {}),
      ...(excluded && opening ? { exclude: opening.id } : {}),
      ...(snapped && opening ? { snap: opening.id } : {}),
      ...(warpsWithBuild ? { warpsWithBuild } : {}),
      ...(makeupMask ? { makeupMask } : {}),
      ...(clipToHead ? { clipToHead } : {}),
      ...(keep ? { keep } : {}),
      ...(blendId ? { blendId } : {}),
    })),
    options: [{ id: crypto.randomUUID(), name: `${name} 1` }],
  };
  if (usual && drawn.some((l) => l.back)) {
    const back = { id: crypto.randomUUID(), name: "Back" };
    component.name = "Front";
    part.components?.push(back);
    part.layers.forEach((l, i) => { if (drawn[i]?.back) l.partId = back.id; });
  }
  const isBack = (l: (typeof drawn)[number]) => l.back === true;
  const stack = [...drawn.filter(isBack).map((l) => l.id), ...doc.stack, ...drawn.filter((l) => !isBack(l)).map((l) => l.id)];
  // Its first option is worn at once, so there is something to draw on.
  const character = withPicks(doc.character, part, [part.options[0]!.id]);
  // A blend one of its layers sits with comes along, if the kit lost it.
  const blends = [...doc.blends, ...START_BLENDS.filter((b) => layers.some((l) => l.blendId === b.id) && !doc.blends.some((x) => x.id === b.id))];
  return { ...doc, blends, parts: [...others, part], folders: withFolder(doc.folders, part.group), stack, character, partId: part.id, optionId: part.options[0]!.id, layerId: part.layers[part.layers.length - 1]!.id };
}

const MATERIAL_LAYER: Record<string, string> = { skin: "Skin", shadow: "Shadow", lips: "Lips", hair: "Hair", eyes: "Iris", plain: "Picture", ink: "Ink", makeup: "Makeup", own: "Colour", brows: "Brows", beard: "Hair", whites: "White", pupil: "Pupil" };

/** A drawing's side is kept between these, in pixels. */
export const MIN_SIDE = 64, MAX_SIDE = 2048, USUAL_SIDE = 768;
export const sideOf = (v: unknown, otherwise = USUAL_SIDE): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_SIDE, Math.max(MIN_SIDE, n)) : otherwise;
};
/** The canvases offered by name: how much of the character is drawn, its size, and the categories it starts with. */
export const CANVASES: readonly { id: string; name: string; about: string; width: number; height: number; parts: readonly string[] }[] = [
  { id: "bust", name: "Bust", about: "Head and shoulders", width: 768, height: 768, parts: ["Body", "Clothes", "Ears", "Face", "Blush", "Nose", "Mouth", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eye makeup", "Eyelashes", "Eyebrows", "Hair", "Headwear"] },
  { id: "half", name: "Half body", about: "Head to waist", width: 768, height: 1024, parts: ["Body", "Tops", "Ears", "Face", "Blush", "Nose", "Mouth", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eye makeup", "Eyelashes", "Eyebrows", "Hair", "Headwear"] },
  { id: "full", name: "Full body", about: "Head to toe, with clothes", width: 1024, height: 1536, parts: ["Body", "Shoes", "Bottoms", "Tops", "Ears", "Face", "Blush", "Nose", "Mouth", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eye makeup", "Eyelashes", "Eyebrows", "Hair", "Headwear"] },
];

export const START: Doc = {
  format: FORMAT,
  name: "",
  width: USUAL_SIDE,
  height: USUAL_SIDE,
  palettes: [...DEFAULT_MATERIALS],
  blends: [...START_BLENDS],
  parts: [{ id: "face", name: "Face", group: "Base", layers: [{ id: "face-skin", name: "Skin", palette: "skin" }], options: [{ id: "face-1", name: "Face 1" }] }],
  folders: [{ name: "Base", keep: true }],
  stack: ["face-skin"],
  partId: "face",
  layerId: "face-skin",
  character: { picks: {}, colours: { skin: "medium" } },
  saved: [],
};

/** The first named feature is immediately paintable, even with no palettes. */
export function blankKit(width: number, height: number, feature: string, name = ""): Doc {
  const empty: Doc = { ...START, name, width: sideOf(width), height: sideOf(height), parts: [], palettes: [], folders: [], stack: [], character: { picks: {} } };
  return newPart(empty, feature, { name: feature, palette: "", many: false, canBeEmpty: false });
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
/** The kit's blends as stored: what can't be read is left out. */
function readBlends(v: unknown): BlendPreset[] {
  if (!Array.isArray(v)) return [...START_BLENDS];
  const read = (v as BlendPreset[]).filter((b) => isObj(b) && typeof b.id === "string" && b.id && isBlend(b.blend))
    .map((b) => ({ id: b.id, name: typeof b.name === "string" ? b.name.trim() : "", blend: b.blend, opacity: typeof b.opacity === "number" && b.opacity >= 0 && b.opacity <= 1 ? b.opacity : 1 }));
  return read.filter((b, i) => read.findIndex((x) => x.id === b.id) === i);
}
/** The kit's folders as stored, with every folder a slot is in. */
function readFolders(v: unknown, parts: readonly Part[]): Folder[] {
  const read = (Array.isArray(v) ? (v as Folder[]) : []).filter((f) => isObj(f) && typeof f.name === "string" && f.name.trim()).map((f) => ({ name: f.name.trim(), ...(f.keep === true ? { keep: true as const } : {}) }));
  const once = read.filter((f, i) => read.findIndex((x) => x.name === f.name) === i);
  return parts.reduce<Folder[]>((all, p) => withFolder(all, folderOf(p)), once);
}
/** A layer's blend, if the kit has it. */
const readBlend = (l: Layer, blends: BlendPreset[]): Layer => (l.blendId === undefined || blends.some((b) => b.id === l.blendId) ? l : { ...l, blendId: undefined });
/** A new blend, starting as a copy of one (or plain), with a name no other has. */
export function withNewBlend(doc: Doc, id: string, from?: BlendPreset): Doc {
  let name = "Blend", n = 1;
  while (doc.blends.some((b) => b.name === name)) name = `Blend ${++n}`;
  return { ...doc, blends: [...doc.blends, { id, name, blend: from?.blend ?? "multiply", opacity: from?.opacity ?? 1 }] };
}
/** A blend taken out of the kit: the layers that sat with it cover what is under them again. */
export const withoutBlend = (doc: Doc, id: string): Doc => ({ ...doc, blends: doc.blends.filter((b) => b.id !== id), parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.blendId === id ? { ...l, blendId: undefined } : l)) })) });
/** Saved or opened data as a kit, or nothing when it isn't one. */
export function readDoc(v: unknown): Doc | undefined {
  if (!isObj(v) || v["format"] !== FORMAT || !Array.isArray(v["parts"])) return undefined;
  const palettes = readMaterials(v["palettes"]), blends = readBlends(v["blends"]);
  const parts = (v["parts"] as Part[]).filter(
    (p) => isObj(p) && typeof p.id === "string" && Array.isArray(p.options) && p.options.length > 0
      && Array.isArray(p.layers) && p.layers.length > 0 && p.layers.every((l) => isObj(l) && typeof l.id === "string"),
  ).map((p) => ({ ...p, layers: p.layers.map((l) => readBlend(!l.palette || palettes.some((m) => m.id === l.palette) ? l : { ...l, palette: "" }, blends)) }));
  if (!parts.length) return undefined;
  // A layer only some options have: the ones that are still there. One that no option has is gone, unless it is the last.
  for (const p of parts) {
    if (p.palette && !palettes.some((m) => m.id === p.palette)) return undefined;
    if (p.components && (!Array.isArray(p.components) || p.components.some((x) => !x || typeof x.id !== "string" || typeof x.name !== "string"))) return undefined;
    if (p.layers.some((l) => l.partId && !p.components?.some((x) => x.id === l.partId))) return undefined;
    const ids = new Set(p.options.map((o) => o.id));
    const read = p.layers.map((l) => (Array.isArray(l.only) ? { ...l, only: l.only.filter((id) => ids.has(id)) } : l)).filter((l) => !l.only || l.only.length > 0);
    if (read.length) p.layers = read;
    if (p.options.some((o) => !layersOf(p, o).length)) return undefined;
  }
  // A cut or snap by an opening that is gone, or that is no opening any more, is cleared.
  const openings = new Set(parts.flatMap((p) => p.layers.filter((l) => l.mask).map((l) => l.id)));
  for (const p of parts) {
    p.layers = p.layers.map((l) => ({
      ...l,
      ...(l.clip !== undefined && (l.mask || !openings.has(l.clip)) ? { clip: undefined } : {}),
      ...(l.exclude !== undefined && (l.mask || !openings.has(l.exclude)) ? { exclude: undefined } : {}),
      ...(l.snap !== undefined && (l.mask || !openings.has(l.snap)) ? { snap: undefined } : {}),
    }));
  }
  // What was drawn on an option that is gone counts as drawn on the first.
  const shapes = new Set(parts.filter((p) => p.layers.some((l) => l.mask)).flatMap((p) => p.options.map((o) => o.id)));
  for (const p of parts) p.options = p.options.map(({ drawnOn, ...o }) => (drawnOn !== undefined && shapes.has(drawnOn) ? { ...o, drawnOn } : o));
  const layerIds = parts.flatMap((p) => p.layers.map((l) => l.id));
  const kept = (Array.isArray(v["stack"]) ? (v["stack"] as string[]) : []).filter((id) => layerIds.includes(id));
  const part = parts.find((p) => p.id === v["partId"]) ?? parts[0]!;
  const c = isObj(v["character"]) ? (v["character"] as Character) : START.character;
  const character = (x: Character): Character => {
    const build = x.build !== undefined ? clampBuild(x.build) : 0;
    return {
      ...others(x, CHARACTER_FIELDS),
      links: Array.isArray(x.links) ? x.links.filter(g => Array.isArray(g) && g.length > 1 && g.every(a => typeof a === "string")) : undefined,
      picks: isObj(x.picks) ? x.picks : {},
      fades: isObj(x.fades) ? Object.fromEntries(Object.entries(x.fades).flatMap(([id, n]) => (typeof n === "number" && n >= 0 && n <= 1 ? [[id, n]] : []))) : undefined,
      ...(build ? { build } : {}),
      name: typeof x.name === "string" && x.name ? x.name : undefined,
      colours: isObj(x.colours) ? Object.fromEntries(Object.entries(x.colours).filter(([, id]) => typeof id === "string")) as Record<string, string> : undefined,
      ...(Array.isArray(x.off) && x.off.some((id) => typeof id === "string") ? { off: x.off.filter((id) => typeof id === "string") } : {}),
    };
  };
  const band = isObj(v["buildBand"]) && typeof v["buildBand"]["start"] === "number" && typeof v["buildBand"]["end"] === "number" && v["buildBand"]["end"] > v["buildBand"]["start"]
    ? { start: Math.max(0, Math.min(1, v["buildBand"]["start"] as number)), end: Math.max(0, Math.min(1, v["buildBand"]["end"] as number)) }
    : undefined;
  const cast = isObj(v["cast"]) ? (v["cast"] as Cast) : undefined;
  const people = (Array.isArray(cast?.people) ? cast.people : []).filter((p) => isObj(p) && isObj(p.character)).map((p) => ({ character: character(p.character), ...(p.kept ? { kept: true as const } : {}) }));
  return {
    ...others(v, DOC_FIELDS),
    format: FORMAT,
    name: typeof v["name"] === "string" ? v["name"].trim() : "",
    width: sideOf(v["width"]),
    height: sideOf(v["height"]),
    palettes,
    blends,
    parts,
    folders: readFolders(v["folders"], parts),
    ...(Array.isArray(v["buildOrder"]) ? { buildOrder: (v["buildOrder"] as unknown[]).filter((n): n is string => typeof n === "string") } : {}),
    stack: [...new Set(kept), ...layerIds.filter((id) => !kept.includes(id))],
    partId: part.id,
    optionId: part.options.find((o) => o.id === v["optionId"])?.id,
    layerId: (part.layers.find((l) => l.id === v["layerId"]) ?? part.layers[0]!).id,
    character: character(c),
    ...(cast && people[cast.on] ? { cast: { people, on: cast.on } } : {}),
    levels: isObj(v["levels"]) ? Object.fromEntries(Object.entries(v["levels"]).flatMap(([key, l]) => { const read = readLevels(l); return read ? [[key, read]] : []; })) : undefined,
    imports: isObj(v["imports"]) ? Object.fromEntries(Object.entries(v["imports"] as Record<string, { optionId: string; layerId: string }>).filter(([, p]) => isObj(p) && typeof p.optionId === "string" && typeof p.layerId === "string")) : undefined,
    guide: readGuide(v["guide"]),
    ...(band ? { buildBand: band } : {}),
    saved: (Array.isArray(v["saved"]) ? (v["saved"] as Saved[]) : []).filter((s) => isObj(s) && typeof s.id === "string").map((s) => ({ ...character(s), id: s.id, name: String(s.name) })),
  };
}

/** The picture an option has on a layer is kept under this name (on the device, in a kit file, on the graphics card). */
export const pictureKey = (option: Option, layer: Layer) => `${option.id}:${layer.id}`;
export const pictureKeys = (doc: Doc) => doc.parts.flatMap((p) => p.options.flatMap((o) => layersOf(p, o).map((l) => pictureKey(o, l))));

/** The options of a part a character wears: one or none, or any number for a part worn several at once. */
export function wornOf(c: Character, part: Part): Option[] {
  const v = c.picks[part.id];
  const ids = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
  const found = part.options.filter((o) => ids.includes(o.id));
  if (part.many) return found;
  if (v === null && part.canBeEmpty) return [];
  return [found[0] ?? part.options[0]!];
}
/** The option a part shows on a character, if any (worn several at once: the last of them). */
export const pickOf = (c: Character, part: Part): Option | undefined => wornOf(c, part).at(-1);
/** The brush stays on its own option when equipment changes in Build. */
export const drawingOption = (doc: Doc, feature: Part) =>
  feature.options.find((o) => o.id === doc.optionId) ?? pickOf(doc.character, feature) ?? feature.options[0];

export const withPick = (c: Character, partId: string, optionId: string | null): Character => ({ ...c, picks: { ...c.picks, [partId]: optionId } });
/** The character wearing exactly this one option of a part. */
export const wearingOnly = (c: Character, part: Part, optionId: string): Character => withPicks(c, part, [optionId]);
const withPicks = (c: Character, part: Part, ids: string[]): Character => ({ ...c, picks: { ...c.picks, [part.id]: part.many ? ids : ids[0] ?? null } });
/** Replace exactly one equipped item without adding or removing other items. */
export function swapWorn(c: Character, p: Part, from: Option, to: Option): Character {
  const worn = wornOf(c, p);
  if (!worn.includes(from) || worn.includes(to) || !p.options.includes(to)) return c;
  return withPicks(c, p, worn.map((o) => o === from ? to.id : o.id));
}
/** Puts an option of a part worn several at once on, or takes it off. */
export function toggled(c: Character, part: Part, optionId: string): Character {
  const ids = wornOf(c, part).map((o) => o.id);
  return withPicks(c, part, ids.includes(optionId) ? ids.filter((id) => id !== optionId) : [...ids, optionId]);
}
/** The skin colour the skin-aware blends look at: the character's in the palette called skin, where the kit has one. */
export const skinOf = (doc: Doc, c: Character) => colourOf(doc, c, SKIN).colour;

/** How strongly a character shows a part, 0–1. */
/** Whether an option has a layer: every option has it, unless it is only for some. */
export const hasLayer = (layer: Layer, option: Option | undefined): boolean => !layer.only || (!!option && layer.only.includes(option.id));
/** The layers an option is drawn on: its part's, and its own. */
export const layersOf = (part: Part, option: Option | undefined): Layer[] => part.layers.filter((l) => hasLayer(l, option));
/** Front to back, including only the layers available on this particular item. */
export const artworkLayers = (doc: Doc, part: Part, option: Option | undefined) =>
  layersOf(part, option).sort((a, b) => doc.stack.indexOf(b.id) - doc.stack.indexOf(a.id));
export function artworkLayer(doc: Doc, part: Part, option: Option | undefined) {
  const available = artworkLayers(doc, part, option);
  return available.find((l) => l.id === doc.layerId) ?? available.find((l) => !l.mask && !isOff(doc.character ?? { picks: {} }, l)) ?? available[0];
}
/**
 * A new layer on a part, in front of its front-most one, coloured like that one. With an option: only that option
 * has it (a coat's buttons).
 */
export function withNewLayer(doc: Doc, partId: string, id: string, name: string, optionId?: string, newPart = false): Doc {
  const part = doc.parts.find((p) => p.id === partId);
  if (!part) return doc;
  const option = part.options.find((o) => o.id === optionId);
  const front = artworkLayers(doc, part, option)[0] ?? part.layers[0]!;
  const anchor = option && part.layers.find((l) => l.id === doc.layerId && hasLayer(l, option)) || front;
  const at = doc.stack.indexOf(anchor.id);
  const components = part.components ?? [];
  let number = 1;
  while (components.some((x) => x.name === `Part ${number}`)) number++;
  const component = newPart ? { id: crypto.randomUUID(), name: `Part ${number}` } : undefined;
  const layer: Layer = { id, name, partId: component?.id ?? anchor.partId, palette: anchor.mask || part.palette ? "" : anchor.palette, ...(optionId ? { only: [optionId] } : {}) };
  return {
    ...doc,
    parts: doc.parts.map((p) => p.id === partId ? { ...p, components: component ? [...components, component] : p.components, layers: [...p.layers, layer] } : p),
    stack: [...doc.stack.slice(0, at + 1), id, ...doc.stack.slice(at + 1)],
  };
}

/** A new option starts with a single independent surface, in the same neighbourhood in the stack. */
export function withBlankOption(doc: Doc, featureId: string, option: Option): Doc {
  const feature = doc.parts.find((p) => p.id === featureId);
  if (!feature) return doc;
  const component = { id: crypto.randomUUID(), name: "Part 1" };
  const layer: Layer = { id: crypto.randomUUID(), name: "Layer 1", palette: "", partId: component.id, only: [option.id] };
  const at = Math.max(...feature.layers.map((l) => doc.stack.indexOf(l.id))) + 1;
  const previous = feature.options.map((o) => o.id);
  const layers = feature.layers.map((l) => l.only ? l : { ...l, only: previous });
  return {
    ...doc,
    parts: doc.parts.map((p) => p === feature ? { ...p, components: [...(p.components ?? []), component], options: [...p.options, option], layers: [...layers, layer] } : p),
    stack: [...doc.stack.slice(0, at), layer.id, ...doc.stack.slice(at)],
    partId: featureId, optionId: option.id, layerId: layer.id,
    character: feature.many ? toggled(doc.character, feature, option.id) : withPick(doc.character, featureId, option.id),
  };
}

export function artworkParts(doc: Doc, feature: Part, option: Option) {
  const groups = new Map<string | undefined, Layer[]>();
  for (const layer of artworkLayers(doc, feature, option)) {
    const layers = groups.get(layer.partId) ?? [];
    layers.push(layer);
    groups.set(layer.partId, layers);
  }
  return [...groups].map(([id, layers]) => ({ id, name: feature.components?.find((x) => x.id === id)?.name, layers }));
}

export const canDeleteLayer = (feature: Part, layer: Layer) =>
  feature.options.every((o) => !hasLayer(layer, o) || layersOf(feature, o).some((l) => l !== layer));

/** An option taken out of a part, with the layers only it had. */
export function withoutOption(doc: Doc, partId: string, optionId: string): Doc {
  const part = doc.parts.find((p) => p.id === partId);
  if (!part) return doc;
  const gone = new Set(part.layers.filter((l) => l.only?.length === 1 && l.only[0] === optionId && part.layers.length > 1).map((l) => l.id));
  const layers = part.layers.filter((l) => !gone.has(l.id)).map((l) => (l.only?.includes(optionId) ? { ...l, only: l.only.filter((id) => id !== optionId) } : l));
  return {
    ...doc,
    parts: doc.parts.map((p) => (p.id === partId ? { ...p, options: p.options.filter((o) => o.id !== optionId), layers, components: p.components?.filter((x) => layers.some((l) => l.partId === x.id)) } : p)),
    stack: doc.stack.filter((id) => !gone.has(id)),
    optionId: doc.optionId === optionId ? undefined : doc.optionId,
    layerId: gone.has(doc.layerId) ? layers[layers.length - 1]!.id : doc.layerId,
  };
}
/** Whether a switch is turned off on a character. */
export const isOff = (c: Character, layer: Layer): boolean => !!layer.optional && !!c.off?.includes(layer.id);
/** A switch turned on or off. */
export const withSwitch = (c: Character, layerId: string, on: boolean): Character => {
  const off = [...(c.off ?? []).filter((id) => id !== layerId), ...(on ? [] : [layerId])];
  const { off: _was, ...rest } = c;
  return off.length ? { ...rest, off } : rest;
};
/** How many ways a part can be worn: its options, and nothing where it can be left off; any of them together where several can be worn. */
export const choicesOf = (p: Part): number => (p.many ? 2 ** p.options.length : p.options.length + (p.canBeEmpty ? 1 : 0));
/** Whether the player picks a part's option: it is theirs to pick, and there is more than one way. */
export const playerPicks = (p: Part): boolean => choicesOf(p) > 1;
/** The colour choices the player has: not what follows another palette, nor a palette that is not theirs to pick, nor one colour alone. */
export const playerAxes = (doc: Doc): string[] => axesOf(doc).filter((a) => !canLock(doc, a) && listFor(doc, a).colours.length > 1);
/** How many different characters a player can make: every option, colour and switch that is theirs, multiplied. */
export function charactersOf(doc: Doc): number {
  const options = doc.parts.filter(playerPicks).reduce((n, p) => n * choicesOf(p), 1);
  const colours = playerAxes(doc).reduce((n, a) => n * listFor(doc, a).colours.length, 1);
  const switches = doc.parts.flatMap((p) => p.layers).filter((l) => l.optional && !l.mask).length;
  return options * colours * 2 ** switches;
}
/** The layers of a slot that fade with its strength: the tint over the rest (lipstick over lips) where it has one, or all of them. */
export function fadingLayers(part: Part): Layer[] {
  if (!part.fades) return [];
  const drawn = part.layers.filter((l) => !l.mask), tint = drawn.filter((l) => !!l.makeupMask || l.palette === "lipstick");
  return tint.length && tint.length < drawn.length ? tint : drawn;
}
export const fadeOf = (c: Character, part: Part): number => (part.fades ? c.fades?.[part.id] ?? 1 : 1);
/** The opening that cuts a layer, with its part. */
export function openingOf(doc: Doc, layer: Layer): { part: Part; layer: Layer } | undefined {
  if (!layer.clip) return undefined;
  for (const part of doc.parts) for (const l of part.layers) if (l.id === layer.clip && l.mask) return { part, layer: l };
  return undefined;
}
/** The picture that cuts a layer on a character: its opening, in the option worn. */
export function clipOf(doc: Doc, c: Character, layer: Layer): string | undefined {
  if (layer.clipToHead) {
    const face = doc.parts.find((p) => !p.many && (p.id === "face" || p.name.toLowerCase() === "face" || p.name.toLowerCase() === "head"));
    const faceLayer = face?.layers.find((l) => !l.mask), worn = face && pickOf(c, face);
    if (faceLayer && worn) return pictureKey(worn, faceLayer);
  }
  const by = openingOf(doc, layer), worn = by && pickOf(c, by.part);
  return by && worn ? pictureKey(worn, by.layer) : undefined;
}
/** The cutout picture that punches a hole in a layer (shows only outside it, e.g. makeup over the eye cutout). */
export function excludeOf(doc: Doc, c: Character, layer: Layer): string | undefined {
  if (!layer.exclude) return undefined;
  for (const part of doc.parts) {
    for (const l of part.layers) {
      if (l.id === layer.exclude && l.mask) {
        const worn = pickOf(c, part);
        return worn ? pictureKey(worn, l) : undefined;
      }
    }
  }
  return undefined;
}
/** The opening a layer follows (eyelashes), with its part. */
export function snapOpeningOf(doc: Doc, layer: Layer): { part: Part; layer: Layer } | undefined {
  if (!layer.snap) return undefined;
  for (const part of doc.parts) for (const l of part.layers) if (l.id === layer.snap && l.mask) return { part, layer: l };
  return undefined;
}
/** The option of the opening's part (the eye shape) an option was drawn on, for a layer that snaps. */
export function drawnOnOf(doc: Doc, layer: Layer, option: Option): { part: Part; option: Option } | undefined {
  const part = snapOpeningOf(doc, layer)?.part;
  return part && { part, option: part.options.find((o) => o.id === option.drawnOn) ?? part.options[0]! };
}
/** The openings an option's layer is carried between on a character. Nothing: it is shown as painted. */
export function snapOf(doc: Doc, c: Character, layer: Layer, option: Option): Snap | undefined {
  const by = snapOpeningOf(doc, layer), worn = by && pickOf(c, by.part), on = drawnOnOf(doc, layer, option);
  return by && worn && on && worn.id !== on.option.id ? { drawn: pictureKey(on.option, by.layer), worn: pictureKey(worn, by.layer) } : undefined;
}
/** The character in the eye shape an option was drawn on, where its layer shows exactly as painted. */
export function asDrawn(doc: Doc, c: Character, layer: Layer, option: Option): Character {
  const on = drawnOnOf(doc, layer, option);
  return on ? wearingOnly(c, on.part, on.option.id) : c;
}
/** The kit with what an option was drawn on set. */
export const withDrawnOn = (doc: Doc, optionId: string, drawnOn: string | undefined): Doc => ({ ...doc, parts: doc.parts.map((p) => (p.options.some((o) => o.id === optionId) ? { ...p, options: p.options.map((o) => (o.id === optionId ? { ...o, drawnOn } : o)) } : p)) });
/** Whether any layer in the kit responds to the Build slider. */
export const hasBuildWarp = (doc: Doc): boolean => doc.parts.some((p) => p.layers.some((l) => l.warpsWithBuild));
/** Whether a layer is a soft-painted makeup mask (blush, eye makeup, lipstick). */
export const isMakeupLayer = (doc: Doc, layer: Layer): boolean => !layer.mask && (!!layer.makeupMask || materialOf(doc, layer).id === "makeup");
/** The folder a slot is in, by name. */
export const folderOf = (p: Part): string | undefined => p.group?.trim() || undefined;
/** Whether a slot stays showing while something else is shown alone: its folder says so. */
export const keepsShowing = (doc: Pick<Doc, "folders">, p: Part): boolean => { const name = folderOf(p); return !!p.keep || (!!name && doc.folders.some((f) => f.name === name && f.keep)); };
/** A slot kept showing, or no longer. */
export const withKeptPart = (doc: Doc, id: string): Doc => ({ ...doc, parts: doc.parts.map((p) => (p.id === id ? { ...p, keep: p.keep ? undefined : true } : p)) });
/** Another slot shown with a slot when only it shows, or no longer. */
export const withShownWith = (doc: Doc, id: string, other: string): Doc => ({ ...doc, parts: doc.parts.map((p) => {
  if (p.id !== id) return p;
  const now = (p.with ?? []).filter((x) => doc.parts.some((q) => q.id === x)), next = now.includes(other) ? now.filter((x) => x !== other) : [...now, other];
  return { ...p, with: next.length ? next : undefined };
}) });
/** The folders with one there; a new one comes first. The one called Base starts out kept showing: the rest is drawn on it. */
const withFolder = (folders: Folder[], name: string | undefined): Folder[] => (!name || folders.some((f) => f.name === name) ? folders : [{ name, ...(name === "Base" ? { keep: true as const } : {}) }, ...folders]);
export type Listed = { /** Absent: slots in no folder. */ name?: string; keep?: true | undefined; parts: Part[] };
/** Slots as they are listed: the ones in no folder first, then folder by folder. */
export function groupsOf(doc: Pick<Doc, "folders">, parts: readonly Part[]): Listed[] {
  const loose = parts.filter((p) => !folderOf(p));
  return [...(loose.length ? [{ parts: loose }] : []), ...doc.folders.map((f) => ({ ...f, parts: parts.filter((p) => folderOf(p) === f.name) }))];
}
/** Slots as Draw lists them: front first. */
export const slotList = (doc: Doc): Listed[] => groupsOf(doc, [...doc.parts].reverse());
/** A slot moved to a folder, by name; nothing: to none. */
export function inFolder(doc: Doc, partId: string, to: string | undefined): Doc {
  const name = to?.trim() || undefined;
  return { ...doc, folders: withFolder(doc.folders, name), parts: doc.parts.map((p) => (p.id === partId ? { ...p, group: name } : p)) };
}
/** A new, empty folder; the kit as it is if it has one called so. */
export const withNewFolder = (doc: Doc, name: string): Doc => ({ ...doc, folders: withFolder(doc.folders, name.trim()) });
/** A folder called something else, where it was. A name another folder has joins the two. */
export function renamedFolder(doc: Doc, name: string, to: string): Doc {
  const joins = doc.folders.some((f) => f.name === to);
  return {
    ...doc,
    ...(doc.buildOrder ? { buildOrder: doc.buildOrder.map((n) => (n === name ? to : n)) } : {}),
    folders: joins ? doc.folders.filter((f) => f.name !== name || name === to) : doc.folders.map((f) => (f.name === name ? { ...f, name: to } : f)),
    parts: doc.parts.map((p) => (folderOf(p) === name ? { ...p, group: to } : p)),
  };
}
/** A folder taken away; its slots stay, in none. */
export const ungrouped = (doc: Doc, name: string): Doc => ({ ...doc, folders: doc.folders.filter((f) => f.name !== name), parts: doc.parts.map((p) => (folderOf(p) === name ? { ...p, group: undefined } : p)) });
/** A folder kept showing, or no longer. */
export const withKeptFolder = (doc: Doc, name: string): Doc => ({ ...doc, folders: doc.folders.map((f) => (f.name === name ? { ...f, keep: f.keep ? undefined : true } : f)) });
/** The folders' names in the order Build lists them. */
export function buildOrderOf(doc: Pick<Doc, "folders" | "buildOrder">): string[] {
  const names = doc.folders.map((f) => f.name), said = [...new Set(doc.buildOrder ?? [])].filter((n) => names.includes(n));
  const rest = doc.folders.filter((f) => !said.includes(f.name));
  return [...said, ...rest.filter((f) => f.keep).map((f) => f.name), ...rest.filter((f) => !f.keep).map((f) => f.name)];
}
/** Slots as Build lists them: the ones in no folder first, then the folders in the order things are chosen in. */
export function buildGroups(doc: Doc): Listed[] {
  const groups = groupsOf(doc, doc.parts), order = buildOrderOf(doc);
  return [...groups.filter((g) => !g.name), ...order.flatMap((n) => groups.filter((g) => g.name === n))];
}
/** A folder one place up (-1) or down (1) in Build. */
export function movedInBuild(doc: Doc, name: string, by: -1 | 1): Doc {
  const order = buildOrderOf(doc), at = order.indexOf(name), to = at + by;
  if (at < 0 || to < 0 || to >= order.length) return doc;
  [order[at], order[to]] = [order[to]!, order[at]!];
  return { ...doc, buildOrder: order };
}
/** A folder one place up (-1) or down (1) the list. */
export function movedFolder(doc: Doc, name: string, by: -1 | 1): Doc {
  const at = doc.folders.findIndex((f) => f.name === name), to = at + by, folders = [...doc.folders];
  if (at < 0 || to < 0 || to >= folders.length) return doc;
  [folders[at], folders[to]] = [folders[to]!, folders[at]!];
  return { ...doc, folders };
}
/** The kit without a slot; the last one stays. Its drawings are the app's to forget. */
export function withoutPart(doc: Doc, id: string): Doc {
  const part = doc.parts.find((p) => p.id === id);
  if (!part || doc.parts.length < 2) return doc;
  const parts = doc.parts.filter((p) => p !== part), next = parts.find((p) => p.id === doc.partId) ?? parts[0]!;
  const layer = next.layers.find((l) => l.id === doc.layerId) ?? next.layers[next.layers.length - 1]!;
  return { ...doc, parts, stack: doc.stack.filter((x) => !part.layers.some((l) => l.id === x)), partId: next.id, layerId: layer.id };
}

/** A character's layers, back to front, each through its material's ramp, on a skin colour. `only`: just that part's. */
export function stackOf(doc: Doc, c: Character, skin: string, only?: Part): MappedLayer[] {
  const [sr, sg, sb] = hexRgb(skin), skinLum = skinLuminance(sr / 255, sg / 255, sb / 255);
  const build = c.build ? clampBuild(c.build) / 100 : 0;
  const band = doc.buildBand ?? DEFAULT_BUILD_BAND;
  return doc.stack.flatMap((layerId): MappedLayer[] => {
    const part = doc.parts.find((p) => p.layers.some((l) => l.id === layerId));
    if (!part || (only && part.id !== only.id)) return [];
    const layer = part.layers.find((l) => l.id === layerId)!;
    if (layer.mask || isOff(c, layer)) return [];
    const m = materialOf(doc, layer), clip = clipOf(doc, c, layer), exclude = excludeOf(doc, c, layer), ramp = layerRamp(doc, c, layer, skin);
    const fade = part.fades && (!layer.makeupMask || part.layers.length === 1 || layer.makeupMask) ? fadeOf(c, part) : 1;
    // In a 2-layer slot like Mouth (Lips + Lipstick), `fades` fades only the lipstick/makeupMask layer so the base mouth stays solid!
    const isTintLayer = (x: Layer) => !!x.makeupMask || x.palette === "lipstick";
    const layerFade = part.fades && part.layers.some(isTintLayer) && !isTintLayer(layer) ? 1 : fade;
    return wornOf(c, part).filter((option) => hasLayer(layer, option)).map((option) => {
      const id = pictureKey(option, layer), snap = snapOf(doc, c, layer, option);
      return {
        id,
        ramp: levelledRamp(ramp, doc.levels?.[id]),
        opacity: m.opacity * layerFade,
        blend: blendOf(m),
        skinLum,
        ...(isKept(m) ? { keep: true } : {}),
        ...(clip ? { clip } : {}),
        ...(exclude ? { exclude } : {}),
        ...(snap ? { snap } : {}),
        ...(layer.warpsWithBuild && build ? { build, buildBand: [band.start, band.end] as const } : {}),
      };
    });
  });
}
/** Brush values already account for levels when painted. Only their display changes with the view. */
export const brushRamp = (doc: Doc, layer: Layer, greyView: boolean) =>
  greyView || layer.mask || layer.keep ? GREY : layerRamp(doc, doc.character, layer, skinOf(doc, doc.character));
/** Grey as a drawing shows it: with its levels, without a material. */
export const greyRamp = (doc: Doc, key: string) => levelledRamp(GREY, doc.levels?.[key]);
/** One option's layer alone, in grey. */
export const greyOf = (doc: Doc, option: Option | undefined, layer: Layer): MappedLayer[] => (option ? [{ id: pictureKey(option, layer), ramp: greyRamp(doc, pictureKey(option, layer)), ...(layer.keep ? { keep: true } : {}) }] : []);
/** The kit with some layers keeping their colours or not, by their ids. */
export const withKeep = (doc: Doc, keep: Record<string, boolean>): Doc => ({ ...doc, parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id in keep ? { ...l, keep: keep[l.id] || undefined } : l)) })) });
/** The kit with a drawing's levels set, or taken off. */
export function withLevels(doc: Doc, key: string, levels: Levels | undefined): Doc {
  const { [key]: _was, ...rest } = doc.levels ?? {};
  return { ...doc, levels: levels ? { ...rest, [key]: levels } : rest };
}


const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Another character: an option by chance for every part, sometimes nothing where it can be left off, other colours. */
export function randomCharacter(doc: Doc): Character {
  const picks: Character["picks"] = {};
  for (const p of doc.parts) picks[p.id] = p.many ? p.options.filter(() => Math.random() < 0.3).map((o) => o.id) : p.canBeEmpty && Math.random() < 1 / (p.options.length + 1) ? null : any(p.options).id;
  // A colour by chance for every choice, mostly the first where the palette says so; what is locked to another stays so.
  const colours: Record<string, string> = {};
  for (const axis of axesOf(doc)) {
    if (canLock(doc, axis)) continue;
    const list = listFor(doc, axis).colours;
    if (list.length) colours[axis] = (!paletteFor(doc, axis)?.usual || Math.random() < 0.12 ? any(list) : list[0]!).id;
  }
  const fades = Object.fromEntries(doc.parts.filter((p) => p.fades).map((p) => {
    const isLip = p.layers.some((l) => l.palette === "lipstick");
    const isMakeup = p.layers.some((l) => l.makeupMask);
    // Natural skin-matched lips in Random (turn +Lipstick on manually); subtle blush/eye makeup occasionally.
    return [p.id, isLip ? 0 : isMakeup ? (Math.random() < 0.35 ? Math.round(25 + Math.random() * 20) / 100 : 0) : Math.round(30 + Math.random() * 70) / 100];
  }));
  const build = hasBuildWarp(doc) ? Math.floor(Math.random() * 29) - 10 : 0;
  const links = doc.character.links;
  for (const group of links ?? []) {
    const first = group.find(a => colours[a]);
    if (first) for (const a of group) if (paletteFor(doc, a) === paletteFor(doc, first)) colours[a] = colours[first]!;
  }
  return { links, colours, picks, fades, ...(build ? { build } : {}) };
}

/** A kit as one file: everything about it and every grey picture, to keep, move to another device or share. */
export type KitFile = { kit: typeof FORMAT; doc: Doc; pictures: Record<string, string> };
export function readKitFile(text: string): KitFile | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (!isObj(v) || !isObj(v["pictures"])) return undefined;
    const doc = readDoc(v["doc"]);
    return doc ? { kit: FORMAT, doc, pictures: v["pictures"] as Record<string, string> } : undefined;
  } catch {
    return undefined;
  }
}
