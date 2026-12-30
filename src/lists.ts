/**
 * The kit's colour lists. A colour is an id, a name and a colour, as a skin tone is, and characters keep the id: a
 * colour changed in its list changes on everyone who wears it. Skin tones are a list too, kept in `tones`.
 * No screens in here, and nothing imported from kit.ts but types: kit.ts builds on this.
 */
import { keptAs, rampOf, type Colours, type Material, type Tone } from "./paint/ramp";
import { tunedAs, untuned } from "./paint/tuning";
import type { Character, Doc, Layer, Part } from "./kit";

export type Colour = Tone;
export type ColourList = { id: string; name: string; colours: Colour[] };
export const SKIN = "skin";

const HEX = /^#[0-9a-f]{6}$/i;
/** The id of a colour a new kit starts with. */
const idFor = (list: string, hex: string) => `${list}-${hex.slice(1).toLowerCase()}`;
type Named = readonly (readonly [name: string, hex: string])[];
/** The lists by id, with the four colours a new kit has in each. */
const LISTS: Record<string, { name: string; start: Named }> = {
  hair: { name: "Hair", start: [["Brown", "#4a3022"], ["Black", "#242026"], ["Auburn", "#9e4324"], ["Blonde", "#c99b52"]] },
  eyes: { name: "Eyes", start: [["Green", "#3c8c5c"], ["Blue", "#4b7cb5"], ["Brown", "#7a5332"], ["Amber", "#c4822e"]] },
  eyeball: { name: "Eyeball", start: [["Natural", "#ece6e0"], ["Bloodshot", "#e0b4ae"], ["Amber", "#e0c581"], ["Black", "#2c2634"]] },
  pupil: { name: "Pupil", start: [["Dark", "#120e12"], ["Crimson", "#7c1a20"], ["Golden", "#c9962e"], ["Pale", "#d8d4d0"]] },
  clothes: { name: "Clothes", start: [["Blue", "#35507f"], ["Red", "#a83840"], ["Cream", "#e8e4dc"], ["Charcoal", "#2b2b33"]] },
  headwear: { name: "Headwear", start: [["Plum", "#5a3d66"], ["Rust", "#7a3b34"], ["Slate", "#324c5c"], ["Moss", "#3e5942"]] },
  accessories: { name: "Accessories", start: [["Gold", "#b9a063"], ["Copper", "#c9803a"], ["Red", "#a83840"], ["Charcoal", "#2b2b33"]] },
  makeup: { name: "Makeup", start: [["Rose", "#a65152"], ["Berry", "#8c2f39"], ["Wine", "#591a26"], ["Terracotta", "#9c5844"]] },
};
/** Every kit has these; makeup comes with its slot. */
const ALWAYS = ["hair", "eyes", "eyeball", "pupil", "clothes", "accessories"];
const startList = (id: string): ColourList => ({ id, name: LISTS[id]!.name, colours: LISTS[id]!.start.map(([name, colour]) => ({ id: idFor(id, colour), name, colour })) });
export const startLists = (): ColourList[] => ALWAYS.map(startList);
/** The lists with one a new slot brings, if it isn't there. */
export const withList = (lists: ColourList[], id: string | undefined): ColourList[] => (!id || !LISTS[id] || lists.some((l) => l.id === id) ? lists : [...lists, startList(id)]);

// ----- which colour a layer is in -----
/** The material a layer is coloured as; a layer that keeps its colours has one of its own. */
export const materialOf = (doc: Pick<Doc, "materials" | "blends">, layer: Layer): Material => {
  if (!layer.keep || layer.mask) return doc.materials.find((m) => m.id === layer.material) ?? doc.materials[0]!;
  const sits = doc.blends.find((b) => b.id === layer.blendId);
  return keptAs(sits?.blend, sits?.opacity);
};
/** Every layer whose colour is its own, not the hair's or the skin's. */
export const hasOwnColour = (doc: Doc, layer: Layer) => materialOf(doc, layer).source === "own";
/** The list for an own colour that names none: by what the material is for. */
const usualList = (m: Material) => { const kind = m.from ?? m.id; return kind === "whites" ? "eyeball" : kind === "pupil" ? "pupil" : kind === "makeup" || kind === "lipstick" ? "makeup" : "clothes"; };
/** Whether a material is for things worn, not for eyes. */
export const clothesMaterial = (m: Material) => usualList(m) === "clothes";
/**
 * What a character's colour choice is for: "skin", "hair", "eyes", "brows", "beard", or a layer's id. Layers with the
 * same one change colour together. Nothing: the layer has one look.
 */
export function axisOf(doc: Doc, layer: Layer): string | undefined {
  const { source } = materialOf(doc, layer);
  return source === "none" ? undefined : source === "own" ? layer.id : source;
}
const layerOf = (doc: Doc, axis: string) => doc.parts.flatMap((p) => p.layers).find((l) => l.id === axis);
const SHARED: Record<string, string> = { skin: SKIN, hair: "hair", brows: "hair", beard: "hair", eyes: "eyes" };
/** The list a choice is made from. */
export function listFor(doc: Doc, axis: string): ColourList {
  if (axis === SKIN) return { id: SKIN, name: "Skin", colours: doc.tones };
  const find = (id: string | undefined) => doc.lists.find((l) => l.id === id);
  const layer = SHARED[axis] ? undefined : layerOf(doc, axis);
  return find(SHARED[axis]) ?? find(layer?.list) ?? find(layer && usualList(materialOf(doc, layer))) ?? doc.lists[0]!;
}
const chosen = (c: Character, axis: string): string | undefined =>
  axis === SKIN ? c.toneId : axis === "hair" ? c.hair : axis === "eyes" ? c.eyes : axis === "brows" ? c.brows ?? c.hair : axis === "beard" ? c.beard ?? c.hair : c.colours?.[axis];
/** The colour a character has for a choice; the list's first where it has none. */
export function colourOf(doc: Doc, c: Character, axis: string): Colour {
  const { colours } = listFor(doc, axis), id = chosen(c, axis);
  return colours.find((x) => x.id === id) ?? colours[0]!;
}
export const withColour = (c: Character, axis: string, id: string): Character =>
  axis === SKIN ? { ...c, toneId: id } : axis === "hair" || axis === "eyes" || axis === "brows" || axis === "beard" ? { ...c, [axis]: id } : { ...c, colours: { ...c.colours, [axis]: id } };
/** What can be locked to the hair's colour: it is, for as long as it has none of its own. */
export const WITH_HAIR = ["brows", "beard"] as const;
export type WithHair = (typeof WITH_HAIR)[number];
export const canLock = (axis: string | undefined): axis is WithHair => WITH_HAIR.some((a) => a === axis);
export const isLocked = (c: Character, axis: string): boolean => canLock(axis) && c[axis] === undefined;
/** Locked to the hair, or let go in the colour it has now, so nothing looks different. */
export const withLock = (c: Character, axis: WithHair, locked: boolean): Character => ({ ...c, [axis]: locked ? undefined : c[axis] ?? c.hair });
/** A colour picked for a character: on something locked to the hair it is the hair's, and all that is locked goes with it. */
export const withPicked = (c: Character, axis: string, id: string): Character => withColour(c, isLocked(c, axis) ? "hair" : axis, id);
/** The colour a character shows a layer in, when it is the layer's own. */
export const ownColourOf = (doc: Doc, c: Character, layer: Layer): string | undefined => (hasOwnColour(doc, layer) ? colourOf(doc, c, layer.id).colour : undefined);
/** The colours a character's materials are worked out from. `skin`: another skin colour than its own. */
export const coloursOf = (doc: Doc, c: Character, skin = colourOf(doc, c, SKIN).colour): Colours => ({
  skin, hair: colourOf(doc, c, "hair").colour, eyes: colourOf(doc, c, "eyes").colour, brows: colourOf(doc, c, "brows").colour, beard: colourOf(doc, c, "beard").colour,
});
/** The ramp a character shows a layer through. */
export function layerRamp(doc: Doc, c: Character, layer: Layer, skin?: string) {
  const axis = axisOf(doc, layer);
  return rampOf(materialOf(doc, layer), coloursOf(doc, c, skin), ownColourOf(doc, c, layer), axis && colourOf(doc, c, axis).id);
}
/** Every colour a material is had in, each with the choices that take it: from the lists of the layers it is on, or the one it would use. */
export function coloursFor(doc: Doc, m: Material): { colour: Colour; axes: string[] }[] {
  if (m.source === "none") return [];
  const on = doc.parts.flatMap((p) => p.layers).filter((l) => l.material === m.id && !l.keep && !l.mask);
  const axes = m.source !== "own" ? [m.source] : on.map((l) => l.id), out = new Map<string, { colour: Colour; axes: string[] }>();
  for (const axis of axes) for (const colour of listFor(doc, axis).colours) { const there = out.get(colour.id); if (there) there.axes.push(axis); else out.set(colour.id, { colour, axes: [axis] }); }
  if (!axes.length) return (doc.lists.find((l) => l.id === usualList(m)) ?? doc.lists[0]!).colours.map((colour) => ({ colour, axes: [] }));
  return [...out.values()];
}
const withMaterials = (doc: Doc, change: (m: Material) => Material): Doc => { const materials = doc.materials.map(change); return materials.some((m, i) => m !== doc.materials[i]) ? { ...doc, materials } : doc; };
/** Every choice of colour a kit, or one slot of it, has; skin first. */
export function axesOf(doc: Doc, part?: Part): string[] {
  const all = new Set((part ? [part] : doc.parts).flatMap((p) => p.layers.filter((l) => !l.mask).flatMap((l) => axisOf(doc, l) ?? [])));
  return [...["skin", "hair", "brows", "beard", "eyes"].filter((a) => all.has(a)), ...[...all].filter((a) => !SHARED[a])];
}

// ----- changing the lists -----
/** The kit with one list's colours changed; skin tones are its `tones`. */
export const withColours = (doc: Doc, listId: string, change: (colours: Colour[]) => Colour[]): Doc =>
  listId === SKIN ? { ...doc, tones: change(doc.tones) } : { ...doc, lists: doc.lists.map((l) => (l.id === listId ? { ...l, colours: change(l.colours) } : l)) };
export const editColour = (doc: Doc, listId: string, id: string, patch: Partial<Omit<Colour, "id">>): Doc =>
  withColours(doc, listId, (all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
/** A colour's copy, right after it, tuned as it is. */
export const withCopy = (doc: Doc, listId: string, id: string, copy: { id: string; name: string }): Doc =>
  withMaterials(withColours(doc, listId, (all) => all.flatMap((c) => (c.id === id ? [c, { ...c, ...copy }] : [c]))), (m) => tunedAs(m, id, copy.id));
const everyCharacter = (doc: Doc, change: (c: Character) => Character): Doc => ({ ...doc, character: change(doc.character), saved: doc.saved.map((s) => ({ ...change(s), id: s.id, name: s.name })) });
/** Every choice made from a list, whether or not a layer shows it now. */
const choicesFrom = (doc: Doc, listId: string) => [...new Set([...Object.keys(SHARED), ...axesOf(doc)])].filter((a) => listFor(doc, a).id === listId);
/** How many characters show a colour: the presets, and the one on the canvas unless it is one of them. */
export function wearersOf(doc: Doc, listId: string, id: string): number {
  const axes = axesOf(doc).filter((a) => listFor(doc, a).id === listId);
  const look = ({ picks, toneId, hair, eyes, brows, beard, colours, fades }: Character) => JSON.stringify([picks, toneId, hair, eyes, brows, beard, colours, fades]);
  const all: Character[] = [...(doc.saved.some((s) => look(s) === look(doc.character)) ? [] : [doc.character]), ...doc.saved];
  return all.filter((c) => axes.some((a) => colourOf(doc, c, a).id === id)).length;
}
/** The kit without a colour, and what was tuned on it; who wore it wears `to`. A list's last colour stays. */
export function withoutColour(doc: Doc, listId: string, id: string, to: string): Doc {
  if ((listId === SKIN ? doc.tones : doc.lists.find((l) => l.id === listId)?.colours ?? []).length < 2) return doc;
  const axes = choicesFrom(doc, listId);
  // Eyebrows and a beard that match the hair go on doing so.
  const moved = everyCharacter(doc, (c) => axes.reduce((x, a) => ((a === "brows" || a === "beard") && !c[a] ? x : colourOf(doc, c, a).id === id ? withColour(x, a, to) : x), c));
  return withMaterials(withColours(moved, listId, (all) => all.filter((c) => c.id !== id)), (m) => untuned(m, id));
}
/** A layer takes its colour from another list: each character keeps its colour where that list has it too. */
export function withLayerList(doc: Doc, layer: Layer, listId: string): Doc {
  const next: Doc = { ...doc, parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, list: listId } : l)) })) };
  const { colours } = listFor(next, layer.id);
  return everyCharacter(next, (c) => { const was = colourOf(doc, c, layer.id); return withColour(c, layer.id, (colours.find((x) => x.colour.toLowerCase() === was.colour.toLowerCase()) ?? colours[0]!).id); });
}
/** A layer gets a list of its own, starting with the colours it was offered: nothing looks different. */
export function withOwnList(doc: Doc, layer: Layer, id: string, name: string): Doc {
  const was = listFor(doc, layer.id).colours, colours = was.map((c, i) => ({ ...c, id: `${id}-${i + 1}` }));
  const next = withMaterials(doc, (m) => (m.id === layer.material ? was.reduce((x, c, i) => tunedAs(x, c.id, colours[i]!.id), m) : m));
  return withLayerList({ ...next, lists: [...doc.lists, { id, name, colours }] }, layer, id);
}

/** Things by id, stepped back: the ones the change touched are as they were, the others stay. */
function backTo<T extends { id: string }>(now: readonly T[], after: readonly T[], before: readonly T[]): T[] {
  const find = (list: readonly T[], id: string) => list.find((x) => x.id === id);
  return [...now.flatMap((x) => { const a = find(after, x.id), b = find(before, x.id); return a === b ? [x] : b ? [b] : []; }), ...before.filter((x) => !find(after, x.id) && !find(now, x.id))];
}
/**
 * Undoing a change to the lists or the materials: from how the kit was `after` it to how it was `before`, leaving alone what has
 * changed since. Both are whole kits, which costs nothing: a kit is never changed in place.
 */
export function steppedBack(now: Doc, after: Doc, before: Doc): Doc {
  const layers = (d: Doc) => new Map(d.parts.flatMap((p) => p.layers.map((l) => [l.id, l] as const)));
  const was = layers(before), is = layers(after);
  const back = (c: Character, a: Character | undefined, b: Character | undefined): Character => {
    if (!a || !b) return c;
    const out: Character = { ...c, colours: { ...c.colours } };
    for (const k of ["toneId", "hair", "eyes"] as const) if (a[k] !== b[k] && c[k] === a[k]) out[k] = b[k];
    for (const k of ["brows", "beard"] as const) if (a[k] !== b[k] && c[k] === a[k]) out[k] = b[k];
    for (const id of new Set([...Object.keys(a.colours ?? {}), ...Object.keys(b.colours ?? {})])) {
      const x = a.colours?.[id], y = b.colours?.[id];
      if (x === y || c.colours?.[id] !== x) continue;
      if (y === undefined) delete out.colours![id]; else out.colours![id] = y;
    }
    return out;
  };
  return {
    ...now,
    tones: after.tones === before.tones ? now.tones : before.tones,
    lists: backTo(now.lists, after.lists, before.lists),
    materials: backTo(now.materials, after.materials, before.materials),
    parts: now.parts.map((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        const a = is.get(l.id), b = was.get(l.id);
        if (!a || !b) return l;
        return { ...l, ...(a.list !== b.list && l.list === a.list ? { list: b.list } : {}), ...(a.material !== b.material && l.material === a.material ? { material: b.material } : {}) };
      }),
    })),
    character: back(now.character, after.character, before.character),
    saved: now.saved.map((s) => ({ ...back(s, after.saved.find((x) => x.id === s.id), before.saved.find((x) => x.id === s.id)), id: s.id, name: s.name })),
  };
}

// ----- reading them -----
/** Saved lists, made whole; the ones every kit has are put back when they are missing. */
export function readLists(v: unknown): ColourList[] {
  const read = (Array.isArray(v) ? (v as Partial<ColourList>[]) : []).flatMap((l): ColourList[] => {
    if (!l || typeof l !== "object" || typeof l.id !== "string" || !l.id || l.id === SKIN || !Array.isArray(l.colours)) return [];
    const colours = l.colours.filter((c, i, all) => !!c && typeof c.id === "string" && HEX.test(c.colour) && all.findIndex((x) => x?.id === c.id) === i).map((c) => ({ ...c, name: String(c.name ?? "") }));
    return colours.length ? [{ ...l, id: l.id, name: String(l.name ?? ""), colours }] : [];
  });
  const once = read.filter((l, i) => read.findIndex((x) => x.id === l.id) === i);
  return [...once, ...startLists().filter((l) => !once.some((x) => x.id === l.id))];
}
/** A name no colour of the list has. */
export function newColourName(colours: readonly Colour[], name: (n: number) => string): string {
  let n = colours.length + 1;
  while (colours.some((c) => c.name === name(n))) n++;
  return name(n);
}
