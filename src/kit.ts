import { blendOf, DEFAULT_MATERIALS, GREY, isKept, readMaterials, type Material, type Tone } from "./paint/ramp";
import { isBlend, type Blend } from "./paint/blend";
import type { MappedLayer } from "./paint/tone-map";
import { levelledRamp, readLevels, type Levels } from "./paint/levels";
import { readGuide, type Guide } from "./guide";
import type { Cast } from "./people";
import { axesOf, axisOf, clothesMaterial, colourOf, hasOwnColour, layerRamp, listFor, materialOf, readLists, startLists, withColour, withList, type ColourList } from "./lists";

export { hasOwnColour, materialOf } from "./lists";

/**
 * A kit, shaped like Pixel Forge's: **parts** (Face, Eyes, Hair…), each with several **options** (every face,
 * every hairstyle) drawn full-canvas so they all stack at 0,0. New here: a part is drawn on one or more **layers**
 * (Hair: back, front), each with a material (what its grey means: skin, hair, ink…),
 * and the layers of all parts are stacked in one order, so a hair's back can sit behind the face. No React here.
 */
/** `material`: the id of one of the kit's materials. `list`: the colour list its own colour is picked from; absent: the usual one for its material. */
export type Layer = { id: string; name: string; material: string; list?: string | undefined; /** Its pictures keep their own colours; absent: they are grey and coloured by the material. */ keep?: true | undefined; /** With `keep`: how it is mixed with what is under it; absent: it covers it. */ blend?: Blend | undefined; /** With `keep`: how solid it is, 0–1; absent: fully. */ opacity?: number | undefined; /** An opening: never shown itself, it cuts the layers clipped to it to where it is painted. */ mask?: true | undefined; /** The id of the opening that cuts it. */ clip?: string | undefined };
export type Option = { id: string; name: string };
/** `many`: several of its options can be worn at once (tattoos, accessories, face lines). */
export type Part = { id: string; name: string; layers: Layer[]; options: Option[]; canBeEmpty?: boolean | undefined; many?: boolean | undefined; /** The heading it is listed under, with others of the same. */ group?: string | undefined; /** How strongly it shows is set per character (ageing, freckles). */ fades?: boolean | undefined };
/** One character: which option each part shows (null: left off; absent: its first; a list for a part worn several at once, absent: none), and the ids of its colours. */
export type Character = { picks: Record<string, string | null | string[]>; hair: string; eyes: string; /** Absent: the eyebrows match the hair. */ brows?: string | undefined; /** Absent: the beard matches the hair. */ beard?: string | undefined; /** How strongly a part that fades shows, 0–1, by the part's id; absent: fully. */ fades?: Record<string, number> | undefined; toneId: string; /** What the character is called, once it has a name. */ name?: string | undefined; /** The colour of a layer that has its own (a top, a hat), by the layer's id; absent: the first of its list. */ colours?: Record<string, string> | undefined };
export type Saved = Character & { id: string; name: string };
/** What the grid's columns go through: a part's options (its id), or a choice of colour ("colour:" and its axis, see lists.ts). */
export type Compare = string;
export const compareColour = (axis: string): Compare => `colour:${axis}`;
export const comparedAxis = (doc: Doc): string | undefined => { const axis = doc.compare.startsWith("colour:") ? doc.compare.slice(7) : undefined; return axis && axesOf(doc).includes(axis) ? axis : undefined; };
/** A kit kept in this browser, as the list of kits shows it. */
export type KitEntry = { id: string; name: string; width: number; height: number };
/** The number of what a kit stores (docs/kit-format.md). A kit with any other number isn't opened: there is no reading of old ones. */
export const FORMAT = 5;
/** Whether something is a kit, of another format than this app's. */
export const otherFormat = (v: unknown): boolean => isObj(v) && Array.isArray(v["parts"]) && v["format"] !== FORMAT;
/** What is stored beside the fields this app knows: kept as it is, for the app that knows it. */
const others = (v: object, known: readonly string[]): object => Object.fromEntries(Object.entries(v).filter(([k]) => !known.includes(k)));
const CHARACTER_FIELDS = ["picks", "hair", "eyes", "brows", "beard", "fades", "name", "colours", "toneId", "id"];
const DOC_FIELDS = ["format", "name", "width", "height", "tones", "lists", "materials", "parts", "stack", "partId", "layerId", "character", "compare", "levels", "imports", "guide", "saved", "cast"];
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
  parts: Part[];
  /** Every layer's id, back to front. */
  stack: string[];
  partId: string;
  layerId: string;
  /** The character on the canvas. */
  character: Character;
  /** The test characters shown while drawing; absent until they are first rolled. */
  cast?: Cast | undefined;
  compare: Compare;
  /** Characters kept in Build. */
  saved: Saved[];
  /** Levels by drawing (its pictureKey), where they aren't as drawn. */
  levels?: Record<string, Levels> | undefined;
  /** Where image files went when they were imported, by path: dropped again, they update the same drawings. */
  imports?: Record<string, { optionId: string; layerId: string }> | undefined;
  /** The drawing guide over the canvas, once one has been chosen. */
  guide?: Guide | undefined;
};

type UsualLayer = { name: string; material: string; back?: true; list?: string; mask?: true; clipped?: true };
/** The parts offered by name, with the layers a new one starts with (`back`: stacked behind everything). */
export const USUAL_PARTS: readonly { name: string; /** One of its options, in words: "New <one>". */ one: string; canBeEmpty?: true; many?: true; group?: string; fades?: true; /** `clipped`: cut by the opening of its group. */ layers: readonly UsualLayer[] }[] = [
  { name: "Body", one: "body", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Face", one: "face shape", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Ears", one: "ears", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Nose", one: "nose", layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Mouth", one: "mouth", layers: [{ name: "Lips", material: "lips" }] },
  // White, iris, pupil and shine are drawn whole; the opening of the eyelids cuts them, so any goes with any eye shape.
  { name: "Eyeball", one: "eyeball", group: "Eyes", layers: [{ name: "White", material: "whites", clipped: true }] },
  { name: "Iris", one: "iris", group: "Eyes", layers: [{ name: "Iris", material: "eyes", clipped: true }] },
  { name: "Pupil", one: "pupil", group: "Eyes", layers: [{ name: "Pupil", material: "pupil", clipped: true }] },
  { name: "Eye shine", one: "shine", group: "Eyes", canBeEmpty: true, layers: [{ name: "Shine", material: "plain", clipped: true }] },
  { name: "Eyelids", one: "eye shape", group: "Eyes", layers: [{ name: "Opening", material: "plain", mask: true }, { name: "Lids", material: "skin" }] },
  { name: "Eyelashes", one: "eyelashes", group: "Eyes", canBeEmpty: true, layers: [{ name: "Lashes", material: "ink" }] },
  { name: "Eyebrows", one: "eyebrows", layers: [{ name: "Brows", material: "brows" }] },
  { name: "Facial hair", one: "facial hair", canBeEmpty: true, layers: [{ name: "Hair", material: "beard" }] },
  { name: "Face lines", one: "face line", many: true, fades: true, layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Freckles and marks", one: "mark", many: true, fades: true, layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Makeup", one: "makeup", many: true, fades: true, layers: [{ name: "Colour", material: "own", list: "makeup" }] },
  { name: "Tattoos", one: "tattoo", many: true, layers: [{ name: "Ink", material: "ink" }] },
  { name: "Shoes", one: "shoes", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Bottoms", one: "bottom", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Tops", one: "top", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Clothes", one: "clothes", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Hair", one: "hairstyle", canBeEmpty: true, layers: [{ name: "Back", material: "hair", back: true }, { name: "Front", material: "hair" }] },
  { name: "Accessories", one: "accessory", many: true, layers: [{ name: "Colour", material: "own", list: "accessories" }] },
];
/** The usual part one is, by its name. */
const usualPart = (part: Part) => USUAL_PARTS.find((u) => u.name.toLowerCase() === part.name.trim().toLowerCase());
/** What one option of a part is called: "face shape", "tattoo"; a part of your own, its name. */
export const oneOf = (part: Part): string => usualPart(part)?.one ?? part.name.trim().toLowerCase();

/** A part of your own: its name and the three things asked about it. */
export type OwnPart = { name: string; material: string; many: boolean; canBeEmpty: boolean };

/** A new part with one empty option, and where its layers go in the stack: a usual one by name, or one of your own. */
export function newPart(doc: Doc, name: string, own?: OwnPart): Doc {
  const usual = own ? undefined : USUAL_PARTS.find((u) => u.name === name);
  const layers: readonly UsualLayer[] = usual?.layers ?? [{ name: MATERIAL_LAYER[own?.material ?? "plain"] ?? "Colour", material: own?.material ?? "plain" }];
  const drawn = layers.map((l) => ({ ...l, id: crypto.randomUUID() }));
  // The opening its group has already, or the one it brings for what is there.
  const opening = doc.parts.filter((p) => usual?.group && p.group === usual.group).flatMap((p) => p.layers).find((l) => l.mask);
  const brings = drawn.find((l) => l.mask);
  const others = !brings ? doc.parts : doc.parts.map((p) => {
    const was = p.group && p.group === usual?.group ? USUAL_PARTS.find((u) => u.name === p.name) : undefined;
    return was ? { ...p, layers: p.layers.map((l) => (!l.clip && was.layers.some((u) => u.clipped && u.name === l.name) ? { ...l, clip: brings.id } : l)) } : p;
  });
  const part: Part = {
    id: crypto.randomUUID(),
    name,
    canBeEmpty: usual?.canBeEmpty ?? (own?.canBeEmpty || undefined),
    many: usual?.many ?? (own?.many || undefined),
    group: usual?.group,
    fades: usual?.fades,
    layers: drawn.map(({ id, name: n, material, list, mask, clipped }) => ({ id, name: n, material, ...(list ? { list } : {}), ...(mask ? { mask } : {}), ...(clipped && opening ? { clip: opening.id } : {}) })),
    options: [{ id: crypto.randomUUID(), name: `${name} 1` }],
  };
  const isBack = (l: (typeof drawn)[number]) => l.back === true;
  const stack = [...drawn.filter(isBack).map((l) => l.id), ...doc.stack, ...drawn.filter((l) => !isBack(l)).map((l) => l.id)];
  // Its first option is worn at once, so there is something to draw on.
  const character = withPicks(doc.character, part, [part.options[0]!.id]);
  return { ...doc, lists: layers.reduce((all, l) => withList(all, l.list), doc.lists), parts: [...others, part], stack, character, partId: part.id, layerId: part.layers[part.layers.length - 1]!.id };
}

const MATERIAL_LAYER: Record<string, string> = { skin: "Skin", shadow: "Shadow", lips: "Lips", hair: "Hair", eyes: "Iris", plain: "Picture", ink: "Ink", own: "Colour", brows: "Brows", beard: "Hair", whites: "White", pupil: "Pupil" };

/** A drawing's side is kept between these, in pixels. */
export const MIN_SIDE = 64, MAX_SIDE = 2048, USUAL_SIDE = 768;
export const sideOf = (v: unknown, otherwise = USUAL_SIDE): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_SIDE, Math.max(MIN_SIDE, n)) : otherwise;
};
/** The canvases offered by name: how much of the character is drawn, its size, and the categories it starts with. */
export const CANVASES: readonly { id: string; name: string; about: string; width: number; height: number; parts: readonly string[] }[] = [
  { id: "bust", name: "Bust", about: "Head and shoulders", width: 768, height: 768, parts: ["Face", "Ears", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Hair"] },
  { id: "half", name: "Half body", about: "Head to waist", width: 768, height: 1024, parts: ["Body", "Face", "Ears", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Tops", "Hair"] },
  { id: "full", name: "Full body", about: "Head to toe, with clothes", width: 1024, height: 1536, parts: ["Body", "Face", "Ears", "Eyeball", "Iris", "Pupil", "Eye shine", "Eyelids", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Shoes", "Bottoms", "Tops", "Hair"] },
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
  parts: [{ id: "face", name: "Face", layers: [{ id: "face-skin", name: "Skin", material: "skin" }], options: [{ id: "face-1", name: "Face 1" }] }],
  stack: ["face-skin"],
  partId: "face",
  layerId: "face-skin",
  character: { picks: {}, hair: startLists()[0]!.colours[0]!.id, eyes: startLists()[1]!.colours[0]!.id, toneId: "medium" },
  compare: "face",
  saved: [],
};

/** A new, empty kit: a canvas of a size, with the usual categories named, stacked in the usual order. */
export function newKit(width: number, height: number, names: readonly string[], name = ""): Doc {
  let doc: Doc = { ...START, name, width: sideOf(width), height: sideOf(height), parts: [], stack: [], character: { ...START.character, picks: {} } };
  for (const u of USUAL_PARTS) if (names.includes(u.name)) doc = newPart(doc, u.name);
  if (!doc.parts.length) doc = newPart(doc, "Face");
  const first = doc.parts[0]!;
  return { ...doc, partId: first.id, layerId: first.layers[first.layers.length - 1]!.id, compare: first.id };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
/** A layer's blend and opacity, if they make sense. */
function readBlend(l: Layer): Layer {
  if (l.blend === undefined && l.opacity === undefined) return l;
  const { blend, opacity, ...rest } = l, mix = isBlend(blend) ? blend : "normal";
  return { ...rest, ...(mix !== "normal" ? { blend: mix } : {}), ...(typeof opacity === "number" && opacity >= 0 && opacity < 1 ? { opacity } : {}) };
}
/** Saved or opened data as a kit, or nothing when it isn't one. */
export function readDoc(v: unknown): Doc | undefined {
  if (!isObj(v) || v["format"] !== FORMAT || !Array.isArray(v["tones"]) || !v["tones"].length || !Array.isArray(v["parts"])) return undefined;
  const materials = readMaterials(v["materials"]);
  const parts = (v["parts"] as Part[]).filter(
    (p) => isObj(p) && typeof p.id === "string" && Array.isArray(p.options) && p.options.length > 0
      && Array.isArray(p.layers) && p.layers.length > 0 && p.layers.every((l) => isObj(l) && typeof l.id === "string"),
  ).map((p) => ({ ...p, layers: p.layers.map((l) => readBlend(materials.some((m) => m.id === l.material) ? l : { ...l, material: "own" })) }));
  if (!parts.length) return undefined;
  // A cut by an opening that is gone, or that is no opening any more, is no cut.
  const openings = new Set(parts.flatMap((p) => p.layers.filter((l) => l.mask).map((l) => l.id)));
  for (const p of parts) p.layers = p.layers.map((l) => (l.clip !== undefined && (l.mask || !openings.has(l.clip)) ? { ...l, clip: undefined } : l));
  const tones = v["tones"] as Tone[];
  const layerIds = parts.flatMap((p) => p.layers.map((l) => l.id));
  const kept = (Array.isArray(v["stack"]) ? (v["stack"] as string[]) : []).filter((id) => layerIds.includes(id));
  const part = parts.find((p) => p.id === v["partId"]) ?? parts[0]!;
  const c = isObj(v["character"]) ? (v["character"] as Character) : START.character;
  const character = (x: Character): Character => ({
    ...others(x, CHARACTER_FIELDS),
    picks: isObj(x.picks) ? x.picks : {},
    hair: typeof x.hair === "string" ? x.hair : "",
    eyes: typeof x.eyes === "string" ? x.eyes : "",
    brows: typeof x.brows === "string" ? x.brows : undefined,
    beard: typeof x.beard === "string" ? x.beard : undefined,
    fades: isObj(x.fades) ? Object.fromEntries(Object.entries(x.fades).flatMap(([id, n]) => (typeof n === "number" && n >= 0 && n <= 1 ? [[id, n]] : []))) : undefined,
    name: typeof x.name === "string" && x.name ? x.name : undefined,
    colours: isObj(x.colours) ? (x.colours as Record<string, string>) : undefined,
    toneId: tones.some((t) => t.id === x.toneId) ? x.toneId : tones[0]!.id,
  });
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
    parts,
    stack: [...kept, ...layerIds.filter((id) => !kept.includes(id))],
    partId: part.id,
    layerId: (part.layers.find((l) => l.id === v["layerId"]) ?? part.layers[0]!).id,
    character: character(c),
    ...(cast && people[cast.on] ? { cast: { people, on: cast.on } } : {}),
    compare: typeof v["compare"] === "string" ? v["compare"] : parts[0]!.id,
    levels: isObj(v["levels"]) ? Object.fromEntries(Object.entries(v["levels"]).flatMap(([key, l]) => { const read = readLevels(l); return read ? [[key, read]] : []; })) : undefined,
    imports: isObj(v["imports"]) ? Object.fromEntries(Object.entries(v["imports"] as Record<string, { optionId: string; layerId: string }>).filter(([, p]) => isObj(p) && typeof p.optionId === "string" && typeof p.layerId === "string")) : undefined,
    guide: readGuide(v["guide"]),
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
  const by = openingOf(doc, layer), worn = by && pickOf(c, by.part);
  return by && worn ? pictureKey(worn, by.layer) : undefined;
}
/** Whether a slot is the bare base the others lie on: the face, the body, the ears. */
export const isBase = (doc: Doc, p: Part): boolean => !p.many && p.layers.every((l) => !l.mask && materialOf(doc, l).id === "skin");
/** The slots "Show only this" leaves showing: the one asked for (`group`: with all under its heading), on the base. */
export function shownAlone(doc: Doc, id: string, group = false): ReadonlySet<string> {
  const heading = group ? doc.parts.find((p) => p.id === id)?.group?.trim() : undefined;
  return new Set(doc.parts.filter((p) => p.id === id || (heading && p.group?.trim() === heading) || isBase(doc, p)).map((p) => p.id));
}
/** Parts as they are listed: the ones under one heading together, where the first of them is. */
export function groupsOf(parts: readonly Part[]): { name: string | undefined; parts: Part[] }[] {
  const out: { name: string | undefined; parts: Part[] }[] = [];
  for (const p of parts) {
    const name = p.group?.trim() || undefined, there = name && out.find((g) => g.name === name);
    if (there) there.parts.push(p); else out.push({ name, parts: [p] });
  }
  return out;
}

/** A character's layers, back to front, each through its material's ramp, on a skin colour. `only`: just that part's. */
export function stackOf(doc: Doc, c: Character, skin: string, only?: Part): MappedLayer[] {
  return doc.stack.flatMap((layerId): MappedLayer[] => {
    const part = doc.parts.find((p) => p.layers.some((l) => l.id === layerId));
    if (!part || (only && part.id !== only.id)) return [];
    const layer = part.layers.find((l) => l.id === layerId)!;
    if (layer.mask) return [];
    const m = materialOf(doc, layer), clip = clipOf(doc, c, layer), ramp = layerRamp(doc, c, layer, skin);
    return wornOf(c, part).map((option) => {
      const id = pictureKey(option, layer);
      return { id, ramp: levelledRamp(ramp, doc.levels?.[id]), opacity: m.opacity * fadeOf(c, part), blend: blendOf(m), ...(isKept(m) ? { keep: true } : {}), ...(clip ? { clip } : {}) };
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

/** The comparison's columns: one thing changed per column, on whoever a row is (`of`). */
export function columnsOf(doc: Doc): { key: string; name: string; /** What it is a column of, when that is a colour. */ colour?: string; of: (c: Character) => Character }[] {
  const axis = comparedAxis(doc);
  if (axis) {
    // A colour needs something to be seen on: who wears nothing of it gets what the canvas has, or the first there is.
    const having = doc.parts.filter((p) => p.layers.some((l) => axisOf(doc, l) === axis)), first = having[0];
    const dressed = (c: Character) => (!first || having.some((p) => wornOf(c, p).length) ? c : wearingOnly(c, first, (pickOf(doc.character, first) ?? first.options[0]!).id));
    return listFor(doc, axis).colours.map(({ id, name, colour }) => ({ key: id, name, colour, of: (c) => withColour(dressed(c), axis, id) }));
  }
  const part = doc.parts.find((p) => p.id === doc.compare) ?? doc.parts[0]!;
  return part.options.map((o) => ({ key: o.id, name: o.name, of: (c) => wearingOnly(c, part, o.id) }));
}

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Another character: an option by chance for every part, sometimes nothing where it can be left off, other colours. */
export function randomCharacter(doc: Doc): Character {
  const picks: Character["picks"] = {};
  for (const p of doc.parts) picks[p.id] = p.many ? p.options.filter(() => Math.random() < 0.3).map((o) => o.id) : p.canBeEmpty && Math.random() < 1 / (p.options.length + 1) ? null : any(p.options).id;
  // Most eyeballs and pupils in their list's first colour; anything else in any.
  const colours: Record<string, string> = {};
  for (const l of doc.parts.flatMap((p) => p.layers)) if (hasOwnColour(doc, l)) { const list = listFor(doc, l.id).colours; colours[l.id] = (clothesMaterial(materialOf(doc, l)) || Math.random() < 0.12 ? any(list) : list[0]!).id; }
  const fades = Object.fromEntries(doc.parts.filter((p) => p.fades).map((p) => [p.id, Math.round(30 + Math.random() * 70) / 100]));
  // Eyebrows and beard match the hair.
  return { colours, picks, hair: any(listFor(doc, "hair").colours).id, eyes: any(listFor(doc, "eyes").colours).id, fades, toneId: any(doc.tones).id };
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
