import { blendOf, DEFAULT_MATERIALS, GREY, hexRgb, isKept, readMaterials, type Material, type Tone } from "./paint/ramp";
import { isBlend, skinLuminance, type Blend } from "./paint/blend";
import type { MappedLayer, Snap } from "./paint/tone-map";
import { levelledRamp, readLevels, type Levels } from "./paint/levels";
import { readGuide, type Guide } from "./guide";
import type { Cast } from "./people";
import { clothesMaterial, colourOf, hasOwnColour, layerRamp, listFor, materialOf, readLists, startLists, withList, type ColourList } from "./lists";

export { hasOwnColour, materialOf } from "./lists";

/**
 * A kit, shaped like Pixel Forge's: **parts** (Face, Eyes, Hair…), each with several **options** (every face,
 * every hairstyle) drawn full-canvas so they all stack at 0,0. New here: a part is drawn on one or more **layers**
 * (Hair: back, front), each with a material (what its grey means: skin, hair, ink…),
 * and the layers of all parts are stacked in one order, so a hair's back can sit behind the face. No React here.
 */
/** `material`: the id of one of the kit's materials. `list`: the colour list its own colour is picked from; absent: the usual one for its material. */
export type Layer = {
  id: string;
  name: string;
  material: string;
  list?: string | undefined;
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
export type Part = { id: string; name: string; layers: Layer[]; options: Option[]; canBeEmpty?: boolean | undefined; many?: boolean | undefined; /** The heading it is listed under, with others of the same. */ group?: string | undefined; /** How strongly it shows is set per character (ageing, freckles). */ fades?: boolean | undefined };
/** One character: which option each part shows (null: left off; absent: its first; a list for a part worn several at once, absent: none), and the ids of its colours. */
export type Character = { picks: Record<string, string | null | string[]>; hair: string; eyes: string; /** Absent: the eyebrows match the hair. */ brows?: string | undefined; /** Absent: the beard matches the hair. */ beard?: string | undefined; /** How strongly a part that fades shows, 0–1, by the part's id; absent: fully. */ fades?: Record<string, number> | undefined; toneId: string; /** Clamped neck/shoulder build percentage (-12 to +18); absent: 0. */ build?: number | undefined; /** What the character is called, once it has a name. */ name?: string | undefined; /** The colour of a layer that has its own (a top, a hat), by the layer's id; absent: the first of its list. */ colours?: Record<string, string> | undefined };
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
/** The number of what a kit stores (docs/kit-format.md). A kit with any other number isn't opened: there is no reading of old ones. */
export const FORMAT = 7;
/** A named way for a layer that keeps its colours to sit on what is under it: tuned once, used by any layer. */
export type BlendPreset = { id: string; name: string; blend: Blend; /** How solid, 0–1. */ opacity: number };
/** What a kit starts with: ink that settles into the skin, pale or dark. */
export const START_BLENDS: readonly BlendPreset[] = [{ id: "tattoo", name: "Tattoo", blend: "skin-ink", opacity: 1 }];
/** Whether something is a kit, of another format than this app's. */
export const otherFormat = (v: unknown): boolean => isObj(v) && Array.isArray(v["parts"]) && v["format"] !== FORMAT;
/** What is stored beside the fields this app knows: kept as it is, for the app that knows it. */
const others = (v: object, known: readonly string[]): object => Object.fromEntries(Object.entries(v).filter(([k]) => !known.includes(k)));
const CHARACTER_FIELDS = ["picks", "hair", "eyes", "brows", "beard", "fades", "build", "name", "colours", "toneId", "id"];
const DOC_FIELDS = ["format", "name", "width", "height", "tones", "lists", "materials", "blends", "parts", "folders", "base", "stack", "partId", "layerId", "character", "levels", "imports", "guide", "buildBand", "saved", "cast"];
/** `keep`: its slots stay showing while something else is shown alone. */
export type Folder = { name: string; keep?: true | undefined };
export type Doc = {
  format: typeof FORMAT;
  /** What the kit is called; empty until it has a name. */
  name: string;
  /** Every drawing's size in pixels: square for a bust, tall for a whole body. */
  width: number;
  height: number;
  /** The skin colours everything is checked against. */
  tones: Tone[];
  /** Every other colour list. */
  lists: ColourList[];
  /** How each kind of layer is coloured: data, so a kit carries its own look. */
  materials: Material[];
  /** The named blends its layers that keep their colours can sit with. */
  blends: BlendPreset[];
  parts: Part[];
  /** The folders its slots are listed in, in that order; a slot says which by name. One can be empty. */
  folders: Folder[];
  /** Every layer's id, back to front. */
  stack: string[];
  partId: string;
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

type UsualLayer = { name: string; material: string; back?: true; list?: string; mask?: true; clipped?: true; excluded?: true; snapped?: true; warpsWithBuild?: true; makeupMask?: true; clipToHead?: true; keep?: true; blendId?: string };
/** The parts offered by name, with the layers a new one starts with (`back`: stacked behind everything). */
export const USUAL_PARTS: readonly { name: string; /** One of its options, in words: "New <one>". */ one: string; canBeEmpty?: true; many?: true; group?: string; fades?: true; /** `clipped`: cut by the opening of its group. */ layers: readonly UsualLayer[] }[] = [
  { name: "Body", one: "body", group: "Base", layers: [{ name: "Skin", material: "skin", warpsWithBuild: true }] },
  { name: "Body tattoos", one: "body tattoo", group: "Tattoos & Marks", many: true, layers: [{ name: "Ink", material: "ink", keep: true, blendId: "tattoo", warpsWithBuild: true }] },
  { name: "Shoes", one: "shoes", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Bottoms", one: "bottom", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Tops", one: "top", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", material: "own", warpsWithBuild: true }] },
  { name: "Clothes", one: "clothes", group: "Outfit", canBeEmpty: true, layers: [{ name: "Colour", material: "own", warpsWithBuild: true }] },
  { name: "Ears", one: "ears", group: "Base", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Face", one: "face shape", group: "Base", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Face lines", one: "face line", group: "Tattoos & Marks", many: true, fades: true, layers: [{ name: "Skin", material: "skin" }] },
  { name: "Freckles and marks", one: "mark", group: "Tattoos & Marks", many: true, fades: true, layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Tattoos", one: "tattoo", group: "Tattoos & Marks", many: true, layers: [{ name: "Ink", material: "ink" }] },
  { name: "Nose", one: "nose", group: "Face", layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Facial hair", one: "facial hair", group: "Hair", canBeEmpty: true, layers: [{ name: "Hair", material: "beard" }] },
  { name: "Mouth", one: "mouth", group: "Face", fades: true, layers: [{ name: "Lips", material: "lips" }, { name: "Lipstick", material: "lipstick", list: "makeup" }] },
  { name: "Accessories", one: "accessory", group: "Outfit", many: true, layers: [{ name: "Colour", material: "own", list: "accessories" }] },
  // White, iris, pupil and shine are drawn whole; the cutout of the eyelids cuts them, so any goes with any eye shape.
  { name: "Eyeball", one: "eyeball", group: "Eyes", layers: [{ name: "White", material: "whites", clipped: true }] },
  { name: "Iris", one: "iris", group: "Eyes", layers: [{ name: "Iris", material: "eyes", clipped: true }] },
  { name: "Pupil", one: "pupil", group: "Eyes", layers: [{ name: "Pupil", material: "pupil", clipped: true }] },
  { name: "Eye shine", one: "shine", group: "Eyes", canBeEmpty: true, layers: [{ name: "Shine", material: "plain", clipped: true }] },
  { name: "Eyelids", one: "eye shape", group: "Eyes", layers: [{ name: "Cutout", material: "plain", mask: true }, { name: "Lids", material: "skin" }] },
  { name: "Blush", one: "blush", group: "Makeup", canBeEmpty: true, fades: true, layers: [{ name: "Blush", material: "makeup", list: "makeup", makeupMask: true, clipToHead: true, excluded: true }] },
  { name: "Eye makeup", one: "eye makeup", group: "Eyes", many: true, fades: true, layers: [{ name: "Makeup", material: "makeup", list: "makeup", makeupMask: true, excluded: true }] },
  { name: "Eyelashes", one: "eyelashes", group: "Eyes", canBeEmpty: true, layers: [{ name: "Lashes", material: "ink", snapped: true }] },
  { name: "Eyebrows", one: "eyebrows", group: "Face", layers: [{ name: "Brows", material: "brows" }] },
  { name: "Makeup", one: "makeup", group: "Makeup", many: true, fades: true, layers: [{ name: "Colour", material: "makeup", list: "makeup", makeupMask: true }] },
  { name: "Hair", one: "hairstyle", group: "Hair", canBeEmpty: true, layers: [{ name: "Back", material: "hair", back: true, warpsWithBuild: true }, { name: "Front", material: "hair", warpsWithBuild: true }] },
  { name: "Headwear", one: "headwear", group: "Hair", canBeEmpty: true, layers: [{ name: "Colour", material: "own", list: "headwear" }] },
];
/** The usual part one is, by its name. */
const usualPart = (part: Part) => USUAL_PARTS.find((u) => u.name.toLowerCase() === part.name.trim().toLowerCase());
/** What one option of a part is called: "face shape", "tattoo"; a part of your own, its name. */
export const oneOf = (part: Part): string => usualPart(part)?.one ?? part.name.trim().toLowerCase();

/** A part of your own: its name and the three things asked about it. */
export type OwnPart = { name: string; material: string; many: boolean; canBeEmpty: boolean; group?: string };

/** A new part with one empty option, and where its layers go in the stack: a usual one by name, or one of your own. */
export function newPart(doc: Doc, name: string, own?: OwnPart): Doc {
  const usual = own ? undefined : USUAL_PARTS.find((u) => u.name === name);
  const layers: readonly UsualLayer[] = usual?.layers ?? [{ name: MATERIAL_LAYER[own?.material ?? "plain"] ?? "Colour", material: own?.material ?? "plain" }];
  const drawn = layers.map((l) => ({ ...l, id: crypto.randomUUID() }));
  // The cutout its group has already (or the first cutout in the kit for cross-group layers like Blush/Eyelashes), or the one it brings.
  const opening = doc.parts.filter((p) => usual?.group && p.group === usual.group).flatMap((p) => p.layers).find((l) => l.mask)
    ?? doc.parts.flatMap((p) => p.layers).find((l) => l.mask);
  const brings = drawn.find((l) => l.mask);
  const others = !brings ? doc.parts : doc.parts.map((p) => {
    const was = USUAL_PARTS.find((u) => u.name === p.name);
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
  const part: Part = {
    id: crypto.randomUUID(),
    name,
    canBeEmpty: usual?.canBeEmpty ?? (own?.canBeEmpty || undefined),
    many: usual?.many ?? (own?.many || undefined),
    group: usual?.group ?? (own?.group?.trim() || undefined),
    fades: usual?.fades,
    layers: drawn.map(({ id, name: n, material, list, mask, clipped, excluded, snapped, warpsWithBuild, makeupMask, clipToHead, keep, blendId }) => ({
      id,
      name: n,
      material,
      ...(list ? { list } : {}),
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
  const isBack = (l: (typeof drawn)[number]) => l.back === true;
  const stack = [...drawn.filter(isBack).map((l) => l.id), ...doc.stack, ...drawn.filter((l) => !isBack(l)).map((l) => l.id)];
  // Its first option is worn at once, so there is something to draw on.
  const character = withPicks(doc.character, part, [part.options[0]!.id]);
  // A blend one of its layers sits with comes along, if the kit lost it.
  const blends = [...doc.blends, ...START_BLENDS.filter((b) => layers.some((l) => l.blendId === b.id) && !doc.blends.some((x) => x.id === b.id))];
  return { ...doc, blends, lists: layers.reduce((all, l) => withList(all, l.list), doc.lists), parts: [...others, part], folders: withFolder(doc.folders, part.group), stack, character, partId: part.id, layerId: part.layers[part.layers.length - 1]!.id };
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
  tones: [
    { id: "pale", name: "Pale", colour: "#f4d8c8" },
    { id: "medium", name: "Medium", colour: "#c89068" },
    { id: "brown", name: "Brown", colour: "#8a5a3c" },
    { id: "deep", name: "Deep", colour: "#45271b" },
  ],
  lists: startLists(),
  materials: [...DEFAULT_MATERIALS],
  blends: [...START_BLENDS],
  parts: [{ id: "face", name: "Face", group: "Base", layers: [{ id: "face-skin", name: "Skin", material: "skin" }], options: [{ id: "face-1", name: "Face 1" }] }],
  folders: [{ name: "Base", keep: true }],
  stack: ["face-skin"],
  partId: "face",
  layerId: "face-skin",
  character: { picks: {}, hair: startLists()[0]!.colours[0]!.id, eyes: startLists()[1]!.colours[0]!.id, toneId: "medium" },
  saved: [],
};

/** A new, empty kit: a canvas of a size, with the usual categories named, stacked in the usual order. */
export function newKit(width: number, height: number, names: readonly string[], name = ""): Doc {
  let doc: Doc = { ...START, name, width: sideOf(width), height: sideOf(height), parts: [], folders: [], stack: [], character: { ...START.character, picks: {} } };
  for (const u of USUAL_PARTS) if (names.includes(u.name)) doc = newPart(doc, u.name);
  if (!doc.parts.length) doc = newPart(doc, "Face");
  const first = doc.parts[0]!;
  return { ...doc, partId: first.id, layerId: first.layers[first.layers.length - 1]!.id };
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
  if (!isObj(v) || v["format"] !== FORMAT || !Array.isArray(v["tones"]) || !v["tones"].length || !Array.isArray(v["parts"])) return undefined;
  const materials = readMaterials(v["materials"]), blends = readBlends(v["blends"]);
  const parts = (v["parts"] as Part[]).filter(
    (p) => isObj(p) && typeof p.id === "string" && Array.isArray(p.options) && p.options.length > 0
      && Array.isArray(p.layers) && p.layers.length > 0 && p.layers.every((l) => isObj(l) && typeof l.id === "string"),
  // A kit from before Base was a folder like the others says which slots were in it.
  ).map((p) => ({ ...p, ...(Array.isArray(v["base"]) && v["base"].includes(p.id) ? { group: "Base" } : {}), layers: p.layers.map((l) => readBlend(materials.some((m) => m.id === l.material) ? l : { ...l, material: "own" }, blends)) }));
  if (!parts.length) return undefined;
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
  const tones = v["tones"] as Tone[];
  const layerIds = parts.flatMap((p) => p.layers.map((l) => l.id));
  const kept = (Array.isArray(v["stack"]) ? (v["stack"] as string[]) : []).filter((id) => layerIds.includes(id));
  const part = parts.find((p) => p.id === v["partId"]) ?? parts[0]!;
  const c = isObj(v["character"]) ? (v["character"] as Character) : START.character;
  const character = (x: Character): Character => {
    const build = x.build !== undefined ? clampBuild(x.build) : 0;
    return {
      ...others(x, CHARACTER_FIELDS),
      picks: isObj(x.picks) ? x.picks : {},
      hair: typeof x.hair === "string" ? x.hair : "",
      eyes: typeof x.eyes === "string" ? x.eyes : "",
      brows: typeof x.brows === "string" ? x.brows : undefined,
      beard: typeof x.beard === "string" ? x.beard : undefined,
      fades: isObj(x.fades) ? Object.fromEntries(Object.entries(x.fades).flatMap(([id, n]) => (typeof n === "number" && n >= 0 && n <= 1 ? [[id, n]] : []))) : undefined,
      ...(build ? { build } : {}),
      name: typeof x.name === "string" && x.name ? x.name : undefined,
      colours: isObj(x.colours) ? (x.colours as Record<string, string>) : undefined,
      toneId: tones.some((t) => t.id === x.toneId) ? x.toneId : tones[0]!.id,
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
    tones,
    lists: readLists(v["lists"]),
    materials,
    blends,
    parts,
    folders: readFolders(v["folders"], parts),
    stack: [...kept, ...layerIds.filter((id) => !kept.includes(id))],
    partId: part.id,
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
export const pictureKeys = (doc: Doc) => doc.parts.flatMap((p) => p.options.flatMap((o) => p.layers.map((l) => pictureKey(o, l))));

/** The options of a part a character wears: one or none, or any number for a part worn several at once. */
export function wornOf(c: Character, part: Part): Option[] {
  const v = c.picks[part.id];
  const ids = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
  const found = part.options.filter((o) => ids.includes(o.id));
  if (part.many) return found;
  if (v === null) return [];
  return [found[0] ?? part.options[0]!];
}
/** The option a part shows on a character, if any (worn several at once: the last of them). */
export const pickOf = (c: Character, part: Part): Option | undefined => wornOf(c, part).at(-1);
export const withPick = (c: Character, partId: string, optionId: string | null): Character => ({ ...c, picks: { ...c.picks, [partId]: optionId } });
/** The character wearing exactly this one option of a part. */
export const wearingOnly = (c: Character, part: Part, optionId: string): Character => withPicks(c, part, [optionId]);
const withPicks = (c: Character, part: Part, ids: string[]): Character => ({ ...c, picks: { ...c.picks, [part.id]: part.many ? ids : ids[0] ?? null } });
/** Puts an option of a part worn several at once on, or takes it off. */
export function toggled(c: Character, part: Part, optionId: string): Character {
  const ids = wornOf(c, part).map((o) => o.id);
  return withPicks(c, part, ids.includes(optionId) ? ids.filter((id) => id !== optionId) : [...ids, optionId]);
}
export const skinOf = (doc: Doc, c: Character) => (colourOf(doc, c, "skin")).colour;

/** How strongly a character shows a part, 0–1. */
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
export const keepsShowing = (doc: Pick<Doc, "folders">, p: Part): boolean => { const name = folderOf(p); return !!name && doc.folders.some((f) => f.name === name && f.keep); };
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
    folders: joins ? doc.folders.filter((f) => f.name !== name || name === to) : doc.folders.map((f) => (f.name === name ? { ...f, name: to } : f)),
    parts: doc.parts.map((p) => (folderOf(p) === name ? { ...p, group: to } : p)),
  };
}
/** A folder taken away; its slots stay, in none. */
export const ungrouped = (doc: Doc, name: string): Doc => ({ ...doc, folders: doc.folders.filter((f) => f.name !== name), parts: doc.parts.map((p) => (folderOf(p) === name ? { ...p, group: undefined } : p)) });
/** A folder kept showing, or no longer. */
export const withKeptFolder = (doc: Doc, name: string): Doc => ({ ...doc, folders: doc.folders.map((f) => (f.name === name ? { ...f, keep: f.keep ? undefined : true } : f)) });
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
    if (layer.mask) return [];
    const m = materialOf(doc, layer), clip = clipOf(doc, c, layer), exclude = excludeOf(doc, c, layer), ramp = layerRamp(doc, c, layer, skin);
    const fade = part.fades && (!layer.makeupMask || part.layers.length === 1 || layer.makeupMask) ? fadeOf(c, part) : 1;
    // In a 2-layer slot like Mouth (Lips + Lipstick), `fades` fades only the lipstick/makeupMask layer so the base mouth stays solid!
    const isTintLayer = (x: Layer) => !!x.makeupMask || x.material === "lipstick";
    const layerFade = part.fades && part.layers.some(isTintLayer) && !isTintLayer(layer) ? 1 : fade;
    return wornOf(c, part).map((option) => {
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
  // Most eyeballs and pupils in their list's first colour; anything else in any.
  const colours: Record<string, string> = {};
  for (const l of doc.parts.flatMap((p) => p.layers)) if (hasOwnColour(doc, l)) { const list = listFor(doc, l.id).colours; colours[l.id] = (clothesMaterial(materialOf(doc, l)) || Math.random() < 0.12 ? any(list) : list[0]!).id; }
  const fades = Object.fromEntries(doc.parts.filter((p) => p.fades).map((p) => {
    const isLip = p.layers.some((l) => l.material === "lipstick");
    const isMakeup = p.layers.some((l) => l.makeupMask);
    // Natural skin-matched lips in Random (turn +Lipstick on manually); subtle blush/eye makeup occasionally.
    return [p.id, isLip ? 0 : isMakeup ? (Math.random() < 0.35 ? Math.round(25 + Math.random() * 20) / 100 : 0) : Math.round(30 + Math.random() * 70) / 100];
  }));
  const build = hasBuildWarp(doc) ? Math.floor(Math.random() * 29) - 10 : 0;
  // Eyebrows and beard match the hair.
  return { colours, picks, hair: any(listFor(doc, "hair").colours).id, eyes: any(listFor(doc, "eyes").colours).id, fades, ...(build ? { build } : {}), toneId: any(doc.tones).id };
}

/** A kit as one file: everything about it and every grey picture, to keep, move to another device or share. */
export type KitFile = { kit: typeof FORMAT; doc: Doc; pictures: Record<string, string> };
/** `"other"`: it is a kit, of another format than this app's. */
export function readKitFile(text: string): KitFile | "other" | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (!isObj(v) || !isObj(v["pictures"])) return undefined;
    if (otherFormat(v["doc"])) return "other";
    const doc = readDoc(v["doc"]);
    return doc ? { kit: FORMAT, doc, pictures: v["pictures"] as Record<string, string> } : undefined;
  } catch {
    return undefined;
  }
}
