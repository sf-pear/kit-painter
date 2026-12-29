/**
 * The kit's colour lists. A colour is an id, a name and a colour, as a skin tone is, and characters keep the id: a
 * colour changed in its list changes on everyone who wears it. Skin tones are a list too, kept in `tones`.
 * No screens in here, and nothing imported from kit.ts but types: kit.ts builds on this.
 */
import { KEPT, KEPT_DARKENS, rampOf, type Colours, type Material, type Tone } from "./paint/ramp";
import type { Character, Doc, Layer, Part } from "./kit";

export type Colour = Tone;
export type ColourList = { id: string; name: string; colours: Colour[] };
export const SKIN = "skin";

const HEX = /^#[0-9a-f]{6}$/i;
/** A colour's id when it comes from its list and the colour itself: the same file opened twice gives the same ids. */
const idFor = (list: string, hex: string) => `${list}-${hex.slice(1).toLowerCase()}`;
type Named = readonly (readonly [name: string, hex: string])[];
const CLOTHES: Named = [["Cream", "#e8e4dc"], ["Charcoal", "#2b2b33"], ["Red", "#a83840"], ["Orange", "#c9803a"], ["Gold", "#b9a063"], ["Green", "#3d6952"], ["Blue", "#35507f"], ["Purple", "#6d3b69"]];
/** The lists by id. `offered`: the colours kits had before they had lists. `start`: the three a new kit has. */
const LISTS: Record<string, { name: string; offered: Named; start: readonly string[] }> = {
  hair: { name: "Hair", offered: [["Black", "#242026"], ["Brown", "#4a3022"], ["Auburn", "#9e4324"], ["Blonde", "#c99b52"], ["Silver", "#c9c7cf"], ["Blue", "#2e3d66"], ["Green", "#3d6952"], ["Purple", "#6d3b69"]], start: ["Brown", "Black", "Blonde"] },
  eyes: { name: "Eyes", offered: [["Amber", "#c4822e"], ["Green", "#3c8c5c"], ["Blue", "#4b7cb5"], ["Brown", "#7a5332"], ["Violet", "#8e55b5"], ["Red", "#a83840"]], start: ["Green", "Blue", "Brown"] },
  eyeball: { name: "Eyeball", offered: [["Natural", "#ece6e0"], ["Bloodshot", "#e0b4ae"], ["Amber", "#e0c581"], ["Black", "#2c2634"]], start: ["Natural", "Bloodshot", "Black"] },
  pupil: { name: "Pupil", offered: [["Dark", "#120e12"], ["Crimson", "#7c1a20"], ["Golden", "#c9962e"], ["Violet", "#5f3a94"], ["Pale", "#d8d4d0"]], start: ["Dark", "Crimson", "Golden"] },
  clothes: { name: "Clothes", offered: CLOTHES, start: ["Blue", "Red", "Cream"] },
  accessories: { name: "Accessories", offered: CLOTHES, start: ["Gold", "Red", "Charcoal"] },
  makeup: { name: "Makeup", offered: CLOTHES, start: ["Red", "Purple", "Gold"] },
};
/** Every kit has these; makeup comes with its slot. */
const ALWAYS = ["hair", "eyes", "eyeball", "pupil", "clothes", "accessories"];
const listFrom = (id: string, colours: Named): ColourList => ({ id, name: LISTS[id]!.name, colours: colours.map(([name, colour]) => ({ id: idFor(id, colour), name, colour })) });
const startList = (id: string) => listFrom(id, LISTS[id]!.start.map((n) => LISTS[id]!.offered.find(([name]) => name === n)!));
export const startLists = (): ColourList[] => ALWAYS.map(startList);
/** The lists with one a new slot brings, if it isn't there. */
export const withList = (lists: ColourList[], id: string | undefined): ColourList[] => (!id || !LISTS[id] || lists.some((l) => l.id === id) ? lists : [...lists, startList(id)]);

// ----- which colour a layer is in -----
/** The material a layer is coloured as; a layer that keeps its colours has one of its own. */
export const materialOf = (doc: Pick<Doc, "materials">, layer: Layer): Material => layer.keep && !layer.mask ? (layer.darkens ? KEPT_DARKENS : KEPT) : doc.materials.find((m) => m.id === layer.material) ?? doc.materials[0]!;
/** Every layer whose colour is its own, not the hair's or the skin's. */
export const hasOwnColour = (doc: Doc, layer: Layer) => materialOf(doc, layer).source === "own";
/** The list for an own colour that names none: by what the material is for. */
const usualList = (m: Material) => { const kind = m.from ?? m.id; return kind === "whites" ? "eyeball" : kind === "pupil" ? "pupil" : "clothes"; };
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
/** The colour a character shows a layer in, when it is the layer's own. */
export const ownColourOf = (doc: Doc, c: Character, layer: Layer): string | undefined => (hasOwnColour(doc, layer) ? colourOf(doc, c, layer.id).colour : undefined);
/** The colours a character's materials are worked out from. `skin`: another skin colour than its own. */
export const coloursOf = (doc: Doc, c: Character, skin = colourOf(doc, c, SKIN).colour): Colours => ({
  skin, hair: colourOf(doc, c, "hair").colour, eyes: colourOf(doc, c, "eyes").colour, brows: colourOf(doc, c, "brows").colour, beard: colourOf(doc, c, "beard").colour,
});
/** The ramp a character shows a layer through. */
export const layerRamp = (doc: Doc, c: Character, layer: Layer, skin?: string) => rampOf(materialOf(doc, layer), coloursOf(doc, c, skin), ownColourOf(doc, c, layer));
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
/** The kit without a colour; who wore it wears `to`. A list's last colour stays. */
export function withoutColour(doc: Doc, listId: string, id: string, to: string): Doc {
  const axes = choicesFrom(doc, listId);
  // Eyebrows and a beard that match the hair go on doing so.
  const moved = everyCharacter(doc, (c) => axes.reduce((x, a) => ((a === "brows" || a === "beard") && !c[a] ? x : colourOf(doc, c, a).id === id ? withColour(x, a, to) : x), c));
  return withColours(moved, listId, (all) => (all.length > 1 ? all.filter((c) => c.id !== id) : all));
}
/** A layer takes its colour from another list: each character keeps its colour where that list has it too. */
export function withLayerList(doc: Doc, layer: Layer, listId: string): Doc {
  const next: Doc = { ...doc, parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, list: listId } : l)) })) };
  const { colours } = listFor(next, layer.id);
  return everyCharacter(next, (c) => { const was = colourOf(doc, c, layer.id); return withColour(c, layer.id, (colours.find((x) => x.colour.toLowerCase() === was.colour.toLowerCase()) ?? colours[0]!).id); });
}
/** A layer gets a list of its own, starting with the colours it was offered: nothing looks different. */
export const withOwnList = (doc: Doc, layer: Layer, id: string, name: string): Doc =>
  withLayerList({ ...doc, lists: [...doc.lists, { id, name, colours: listFor(doc, layer.id).colours.map((c, i) => ({ ...c, id: `${id}-${i + 1}` })) }] }, layer, id);

/**
 * Undoing a change to the lists: from how the kit was `after` it to how it was `before`, leaving alone what has
 * changed since. Both are whole kits, which costs nothing: a kit is never changed in place.
 */
export function steppedBack(now: Doc, after: Doc, before: Doc): Doc {
  const lists = [...now.lists.flatMap((l) => { const a = after.lists.find((x) => x.id === l.id), b = before.lists.find((x) => x.id === l.id); return a === b ? [l] : b ? [b] : []; }), ...before.lists.filter((l) => !after.lists.some((x) => x.id === l.id) && !now.lists.some((x) => x.id === l.id))];
  const layers = (d: Doc) => new Map(d.parts.flatMap((p) => p.layers.map((l) => [l.id, l.list] as const)));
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
    lists,
    parts: now.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (was.has(l.id) && was.get(l.id) !== is.get(l.id) && l.list === is.get(l.id) ? { ...l, list: was.get(l.id) } : l)) })),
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
/** A character, a layer and a slot as they were stored before there were lists: with colours, not ids. */
type OldLayer = Layer & { colour?: string };
/**
 * A kit from before it had lists. Each list gets the colours it was offered, then the ones its layers and characters
 * have; characters get the ids of the colours they wear, so everything looks as it did.
 * `usual`: the list a new slot of that name uses.
 */
export function listsFromBefore<T extends { parts: Part[]; character: Character; saved: (Character & { id: string; name: string })[]; materials: Material[] }>(doc: T, usual: (part: Part) => string | undefined): T & { lists: ColourList[] } {
  const parts = doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => { const list = materialOf(doc, l).source === "own" && usualList(materialOf(doc, l)) === "clothes" ? usual(p) : undefined; return list ? { ...l, list } : l; }) }));
  const own = parts.flatMap((p) => p.layers.filter((l) => materialOf(doc, l).source === "own").map((l) => ({ layer: l as OldLayer, list: l.list ?? usualList(materialOf(doc, l)) })));
  const lists = new Map([...ALWAYS, ...(own.some((o) => o.list === "makeup") ? ["makeup"] : [])].map((id) => [id, listFrom(id, LISTS[id]!.offered)]));
  /** The id of a colour in a list, put in it when it isn't there. */
  const put = (listId: string, hex: string | undefined): string => {
    const { colours } = lists.get(listId)!;
    if (typeof hex !== "string" || !HEX.test(hex)) return colours[0]!.id;
    const id = idFor(listId, hex);
    if (!colours.some((c) => c.id === id)) colours.push({ id, name: `Colour ${colours.length + 1}`, colour: hex.toLowerCase() });
    return id;
  };
  for (const { layer, list } of own) if (layer.colour) put(list, layer.colour);
  const read = <C extends Character>(c: C): C => ({
    ...c,
    hair: put("hair", c.hair || "#4a3022"),
    eyes: put("eyes", c.eyes || "#3c8c5c"),
    brows: c.brows && put("hair", c.brows),
    beard: c.beard && put("hair", c.beard),
    // The colour the layer had for everyone is each character's own now.
    colours: Object.fromEntries(own.map(({ layer, list }) => [layer.id, put(list, c.colours?.[layer.id] ?? layer.colour ?? "#b9a063")])),
  });
  const character = read(doc.character), saved = doc.saved.map(read);
  return { ...doc, character, saved, lists: [...lists.values()], parts: parts.map((p) => ({ ...p, layers: p.layers.map((l) => { const { colour: _was, ...rest } = l as OldLayer; return materialOf(doc, l).source === "own" ? rest : l; }) })) };
}
/** A name no colour of the list has. */
export function newColourName(colours: readonly Colour[], name: (n: number) => string): string {
  let n = colours.length + 1;
  while (colours.some((c) => c.name === name(n))) n++;
  return name(n);
}
