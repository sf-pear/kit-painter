import { DEFAULT_MATERIALS, GREY, OWN_COLOUR, rampOf, readMaterials, type Colours, type Material, type Tone } from "./paint/ramp";
import type { MappedLayer } from "./paint/tone-map";
import { levelledRamp, readLevels, type Levels } from "./paint/levels";
import { readGuide, type Guide } from "./guide";

/**
 * A kit, shaped like Pixel Forge's: **parts** (Face, Eyes, Hair…), each with several **options** (every face,
 * every hairstyle) drawn full-canvas so they all stack at 0,0. New here: a part is drawn on one or more **layers**
 * (Eyes: whites, iris, brows; Hair: back, front), each with a material (what its grey means: skin, hair, ink…),
 * and the layers of all parts are stacked in one order, so a hair's back can sit behind the face. No React here.
 */
/** `material`: the id of one of the kit's materials. `colour`: the layer's own colour, when its material takes one. */
export type Layer = { id: string; name: string; material: string; colour?: string | undefined };
export type Option = { id: string; name: string };
/** `many`: several of its options can be worn at once (tattoos, accessories, face lines). */
export type Part = { id: string; name: string; layers: Layer[]; options: Option[]; canBeEmpty?: boolean | undefined; many?: boolean | undefined };
/** One character: which option each part shows (null: left off; absent: its first; a list for a part worn several at once, absent: none), and its colours. */
export type Character = { picks: Record<string, string | null | string[]>; hair: string; eyes: string; /** Absent: the eyebrows match the hair. */ brows?: string | undefined; toneId: string; /** What the character is called, once it has a name. */ name?: string | undefined; /** Its own colour for a layer coloured "a colour you pick" (a top, a hat), by the layer's id; absent: the kit's colour for it. */ colours?: Record<string, string> | undefined };
export type Saved = Character & { id: string; name: string };
/** What the grid's columns go through: a part's options (its id), or the hair or eye colours. */
export type Compare = string;
export const COMPARE_HAIR = "colour:hair", COMPARE_EYES = "colour:eyes";
/** A kit kept in this browser, as the list of kits shows it. */
export type KitEntry = { id: string; name: string; width: number; height: number };
export type Doc = {
  /** What the kit is called; empty until it has a name. */
  name: string;
  /** Every drawing's size in pixels: square for a bust, tall for a whole body. */
  width: number;
  height: number;
  /** The skin colours everything is checked against. */
  tones: Tone[];
  /** How each kind of layer is coloured: data, so a kit carries its own look. */
  materials: Material[];
  parts: Part[];
  /** Every layer's id, back to front. */
  stack: string[];
  partId: string;
  layerId: string;
  /** The character on the canvas. */
  character: Character;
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

export const HAIR_COLOURS = ["#242026", "#4a3022", "#9e4324", "#c99b52", "#c9c7cf", "#2e3d66", "#3d6952", "#6d3b69"] as const;
/** Colours offered for clothes and other things with a colour of their own. */
export const OWN_COLOURS = ["#e8e4dc", "#2b2b33", "#a83840", "#c9803a", "#b9a063", "#3d6952", "#35507f", "#6d3b69"] as const;
/** The colour a character shows a layer in, when the layer has a colour of its own. */
export const ownColourOf = (c: Character, layer: Layer): string => c.colours?.[layer.id] ?? layer.colour ?? OWN_COLOUR;
export const EYE_COLOURS = ["#c4822e", "#3c8c5c", "#4b7cb5", "#7a5332", "#8e55b5", "#a83840"] as const;

/** The parts offered by name, with the layers a new one starts with (`back`: stacked behind everything). */
export const USUAL_PARTS: readonly { name: string; /** One of its options, in words: "New <one>". */ one: string; canBeEmpty?: true; many?: true; layers: readonly { name: string; material: string; back?: true }[] }[] = [
  { name: "Body", one: "body", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Face", one: "face shape", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Ears", one: "ears", layers: [{ name: "Skin", material: "skin" }] },
  { name: "Nose", one: "nose", layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Mouth", one: "mouth", layers: [{ name: "Lips", material: "lips" }] },
  // The eyeball is drawn once and shared: only its Iris takes the eye colour. An eye shape is drawn over it: lids in skin, with the opening left clear. Lashes are their own category, in ink, so any shape goes with any lashes.
  { name: "Eyeball", one: "eyeball", layers: [{ name: "Whites", material: "plain" }, { name: "Iris", material: "eyes" }] },
  { name: "Eyes", one: "eye shape", layers: [{ name: "Lids", material: "skin" }] },
  { name: "Eyelashes", one: "eyelashes", canBeEmpty: true, layers: [{ name: "Lashes", material: "ink" }] },
  { name: "Eyebrows", one: "eyebrows", layers: [{ name: "Brows", material: "brows" }] },
  { name: "Facial hair", one: "facial hair", canBeEmpty: true, layers: [{ name: "Hair", material: "hair" }] },
  { name: "Face lines", one: "face line", many: true, layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Freckles and marks", one: "mark", many: true, layers: [{ name: "Shadow", material: "shadow" }] },
  { name: "Makeup", one: "makeup", many: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Tattoos", one: "tattoo", many: true, layers: [{ name: "Ink", material: "ink" }] },
  { name: "Shoes", one: "shoes", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Bottoms", one: "bottom", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Tops", one: "top", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Clothes", one: "clothes", canBeEmpty: true, layers: [{ name: "Colour", material: "own" }] },
  { name: "Hair", one: "hairstyle", canBeEmpty: true, layers: [{ name: "Back", material: "hair", back: true }, { name: "Front", material: "hair" }] },
  { name: "Accessories", one: "accessory", many: true, layers: [{ name: "Colour", material: "own" }] },
];
/** What one option of a part is called: "face shape", "tattoo"; a part of your own, its name. */
export const oneOf = (part: Part): string => USUAL_PARTS.find((u) => u.name.toLowerCase() === part.name.trim().toLowerCase())?.one ?? part.name.trim().toLowerCase();

/** A part of your own: its name and the three things asked about it. */
export type OwnPart = { name: string; material: string; many: boolean; canBeEmpty: boolean };

/** A new part with one empty option, and where its layers go in the stack: a usual one by name, or one of your own. */
export function newPart(doc: Doc, name: string, own?: OwnPart): Doc {
  const usual = own ? undefined : USUAL_PARTS.find((u) => u.name === name);
  const layers: readonly { name: string; material: string; back?: true }[] = usual?.layers ?? [{ name: MATERIAL_LAYER[own?.material ?? "plain"] ?? "Colour", material: own?.material ?? "plain" }];
  const drawn = layers.map((l) => ({ ...l, id: crypto.randomUUID() }));
  const part: Part = {
    id: crypto.randomUUID(),
    name,
    canBeEmpty: usual?.canBeEmpty ?? (own?.canBeEmpty || undefined),
    many: usual?.many ?? (own?.many || undefined),
    layers: drawn.map(({ id, name: n, material }) => ({ id, name: n, material })),
    options: [{ id: crypto.randomUUID(), name: `${name} 1` }],
  };
  const isBack = (l: (typeof drawn)[number]) => "back" in l && l.back === true;
  const stack = [...drawn.filter(isBack).map((l) => l.id), ...doc.stack, ...drawn.filter((l) => !isBack(l)).map((l) => l.id)];
  // Its first option is worn at once, so there is something to draw on.
  const character = withPicks(doc.character, part, [part.options[0]!.id]);
  return { ...doc, parts: [...doc.parts, part], stack, character, partId: part.id, layerId: part.layers[part.layers.length - 1]!.id };
}

const MATERIAL_LAYER: Record<string, string> = { skin: "Skin", shadow: "Shadow", lips: "Lips", hair: "Hair", eyes: "Iris", plain: "Picture", ink: "Ink", own: "Colour", brows: "Brows" };

/** A drawing's side is kept between these, in pixels. */
export const MIN_SIDE = 64, MAX_SIDE = 2048, USUAL_SIDE = 768;
export const sideOf = (v: unknown, otherwise = USUAL_SIDE): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_SIDE, Math.max(MIN_SIDE, n)) : otherwise;
};
/** The canvases offered by name: how much of the character is drawn, its size, and the categories it starts with. */
export const CANVASES: readonly { id: string; name: string; about: string; width: number; height: number; parts: readonly string[] }[] = [
  { id: "bust", name: "Bust", about: "Head and shoulders", width: 768, height: 768, parts: ["Face", "Ears", "Eyeball", "Eyes", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Hair"] },
  { id: "half", name: "Half body", about: "Head to waist", width: 768, height: 1024, parts: ["Body", "Face", "Ears", "Eyeball", "Eyes", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Tops", "Hair"] },
  { id: "full", name: "Full body", about: "Head to toe, with clothes", width: 1024, height: 1536, parts: ["Body", "Face", "Ears", "Eyeball", "Eyes", "Eyelashes", "Eyebrows", "Nose", "Mouth", "Shoes", "Bottoms", "Tops", "Hair"] },
];

export const START: Doc = {
  name: "",
  width: USUAL_SIDE,
  height: USUAL_SIDE,
  tones: [
    { id: "pale", name: "Pale", colour: "#f4d8c8" },
    { id: "medium", name: "Medium", colour: "#c89068" },
    { id: "deep", name: "Deep", colour: "#45271b" },
    { id: "green", name: "Green", colour: "#7ea38e" },
  ],
  materials: [...DEFAULT_MATERIALS],
  parts: [{ id: "face", name: "Face", layers: [{ id: "face-skin", name: "Skin", material: "skin" }], options: [{ id: "face-1", name: "Face 1" }] }],
  stack: ["face-skin"],
  partId: "face",
  layerId: "face-skin",
  character: { picks: {}, hair: HAIR_COLOURS[1], eyes: EYE_COLOURS[1], toneId: "medium" },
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
/** Saved or opened data as a kit, or nothing when it isn't one. */
export function readDoc(v: unknown): Doc | undefined {
  if (!isObj(v) || !Array.isArray(v["tones"]) || !v["tones"].length || !Array.isArray(v["parts"])) return undefined;
  // A kit from before materials were kept in it gets the ones every kit starts with.
  const materials = readMaterials(v["materials"]);
  const parts = (v["parts"] as Part[]).filter(
    (p) => isObj(p) && typeof p.id === "string" && Array.isArray(p.options) && p.options.length > 0
      && Array.isArray(p.layers) && p.layers.length > 0 && p.layers.every((l) => isObj(l) && typeof l.id === "string"),
  ).map((p) => ({ ...p, layers: p.layers.map((l) => (materials.some((m) => m.id === l.material) ? l : { ...l, material: "own" })) }));
  if (!parts.length) return undefined;
  const tones = v["tones"] as Tone[];
  const layerIds = parts.flatMap((p) => p.layers.map((l) => l.id));
  const kept = (Array.isArray(v["stack"]) ? (v["stack"] as string[]) : []).filter((id) => layerIds.includes(id));
  const part = parts.find((p) => p.id === v["partId"]) ?? parts[0]!;
  const c = isObj(v["character"]) ? (v["character"] as Character) : START.character;
  const character = (x: Character): Character => ({
    picks: isObj(x.picks) ? x.picks : {},
    hair: typeof x.hair === "string" ? x.hair : HAIR_COLOURS[1],
    eyes: typeof x.eyes === "string" ? x.eyes : EYE_COLOURS[1],
    brows: typeof x.brows === "string" ? x.brows : undefined,
    name: typeof x.name === "string" && x.name ? x.name : undefined,
    colours: isObj(x.colours) ? (x.colours as Record<string, string>) : undefined,
    toneId: tones.some((t) => t.id === x.toneId) ? x.toneId : tones[0]!.id,
  });
  return {
    name: typeof v["name"] === "string" ? v["name"].trim() : "",
    width: sideOf(v["width"]),
    height: sideOf(v["height"]),
    tones,
    materials,
    parts,
    stack: [...kept, ...layerIds.filter((id) => !kept.includes(id))],
    partId: part.id,
    layerId: (part.layers.find((l) => l.id === v["layerId"]) ?? part.layers[0]!).id,
    character: character(c),
    compare: typeof v["compare"] === "string" ? v["compare"] : parts[0]!.id,
    levels: isObj(v["levels"]) ? Object.fromEntries(Object.entries(v["levels"]).flatMap(([key, l]) => { const read = readLevels(l); return read ? [[key, read]] : []; })) : undefined,
    imports: isObj(v["imports"]) ? Object.fromEntries(Object.entries(v["imports"] as Record<string, { optionId: string; layerId: string }>).filter(([, p]) => isObj(p) && typeof p.optionId === "string" && typeof p.layerId === "string")) : undefined,
    guide: readGuide(v["guide"]),
    saved: (Array.isArray(v["saved"]) ? (v["saved"] as Saved[]) : []).filter((s) => isObj(s) && typeof s.id === "string").map((s) => ({ ...character(s), id: s.id, name: String(s.name) })),
  };
}

/** The material a layer is coloured as. */
export const materialOf = (doc: Doc, layer: Layer): Material => doc.materials.find((m) => m.id === layer.material) ?? doc.materials[0]!;
/** Every layer that has a colour of its own, picked per character. */
export const hasOwnColour = (doc: Doc, layer: Layer) => materialOf(doc, layer).source === "own";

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
export const skinOf = (doc: Doc, c: Character) => (doc.tones.find((t) => t.id === c.toneId) ?? doc.tones[0]!).colour;

/** A character's layers, back to front, each through its material's ramp, on a skin colour. `only`: just that part's. */
export function stackOf(doc: Doc, c: Character, skin: string, only?: Part): MappedLayer[] {
  const colours: Colours = { skin, hair: c.hair, eyes: c.eyes, brows: c.brows };
  return doc.stack.flatMap((layerId): MappedLayer[] => {
    const part = doc.parts.find((p) => p.layers.some((l) => l.id === layerId));
    if (!part || (only && part.id !== only.id)) return [];
    const layer = part.layers.find((l) => l.id === layerId)!;
    const m = materialOf(doc, layer);
    return wornOf(c, part).map((option) => {
      const id = pictureKey(option, layer);
      return { id, ramp: levelledRamp(rampOf(m, colours, ownColourOf(c, layer)), doc.levels?.[id]), opacity: m.opacity, multiply: !!m.multiply };
    });
  });
}
/** Grey as a drawing shows it: with its levels, without a material. */
export const greyRamp = (doc: Doc, key: string) => levelledRamp(GREY, doc.levels?.[key]);
/** One option's layer alone, in grey. */
export const greyOf = (doc: Doc, option: Option | undefined, layer: Layer): MappedLayer[] => (option ? [{ id: pictureKey(option, layer), ramp: greyRamp(doc, pictureKey(option, layer)) }] : []);
/** The kit with a drawing's levels set, or taken off. */
export function withLevels(doc: Doc, key: string, levels: Levels | undefined): Doc {
  const { [key]: _was, ...rest } = doc.levels ?? {};
  return { ...doc, levels: levels ? { ...rest, [key]: levels } : rest };
}

/** The grid's columns: the character with one thing changed per column. */
export function columnsOf(doc: Doc): { key: string; name: string; character: Character }[] {
  const c = doc.character;
  if (doc.compare === COMPARE_HAIR) return HAIR_COLOURS.map((hair) => ({ key: hair, name: "", character: { ...c, hair } }));
  if (doc.compare === COMPARE_EYES) return EYE_COLOURS.map((eyes) => ({ key: eyes, name: "", character: { ...c, eyes } }));
  const part = doc.parts.find((p) => p.id === doc.compare) ?? doc.parts[0]!;
  return part.options.map((o) => ({ key: o.id, name: o.name, character: wearingOnly(c, part, o.id) }));
}

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Another character: an option by chance for every part, sometimes nothing where it can be left off, other colours. */
export function randomCharacter(doc: Doc): Character {
  const picks: Character["picks"] = {};
  for (const p of doc.parts) picks[p.id] = p.many ? p.options.filter(() => Math.random() < 0.3).map((o) => o.id) : p.canBeEmpty && Math.random() < 1 / (p.options.length + 1) ? null : any(p.options).id;
  const hair = any(HAIR_COLOURS);
  // Half the clothes in the kit's own colour, half in another.
  const colours: Record<string, string> = {};
  for (const l of doc.parts.flatMap((p) => p.layers)) if (hasOwnColour(doc, l) && Math.random() < 0.5) colours[l.id] = any(OWN_COLOURS);
  // Mostly matching brows, now and then their own colour.
  return { colours, picks, hair, eyes: any(EYE_COLOURS), brows: Math.random() < 0.25 ? any(HAIR_COLOURS) : undefined, toneId: any(doc.tones).id };
}

/** A kit as one file: everything about it and every grey picture, to keep, move to another device or share. */
export type KitFile = { kit: 2; size: number; doc: Doc; pictures: Record<string, string> };
export function readKitFile(text: string): KitFile | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (!isObj(v) || v["kit"] !== 2 || !isObj(v["pictures"])) return undefined;
    // A kit from before canvases had two sides says its one size beside the doc.
    const doc = readDoc(isObj(v["doc"]) ? { width: v["size"], height: v["size"], ...v["doc"] } : undefined);
    return doc ? { kit: 2, size: Number(v["size"]) || 0, doc, pictures: v["pictures"] as Record<string, string> } : undefined;
  } catch {
    return undefined;
  }
}
