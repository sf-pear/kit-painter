/**
 * The kit's palettes, as the screens ask about them. A colour is an id, a name and a colour, and characters keep the id: a
 * colour changed in its palette changes on everyone who wears it. A character's choices are kept by what they are for:
 * a palette's id (one choice for the whole character), or a layer's (a palette where every layer has its own).
 * No screens in here, and nothing imported from kit.ts but types: kit.ts builds on this.
 */
import { keptAs, rampOf, seedRamp, GREY, rampMaterial, type Palette, type Tone } from "./paint/ramp";
import { tunedAs, untuned } from "./paint/tuning";
import type { Character, Doc, Layer, Part } from "./kit";

export type Colour = Tone;
/** The colours to choose from, and the palette they are kept in. */
export type ColourList = { id: string; name: string; colours: Colour[] };
/** The palette the skin-aware blends and the test characters' tones look at, where the kit has one by this id. */
export const SKIN = "skin";

// ----- which colour a layer is in -----
/** Uncoloured artwork is paintable without a palette. */
export const neutral: Palette = {
  id: "", name: "Grey", opacity: 1, base: "base",
  shades: [{ id: "shadow", at: 0, fixed: "#000000" }, { id: "base", at: 0.5, fixed: "#808080" }, { id: "highlight", at: 1, fixed: "#ffffff" }],
};

export function newPalette(id: string, name: string, colour = ""): Palette {
  const template = { base: "base", shades: [
    { id: "shadow", at: 0, light: 0.45, white: 0, chroma: 1, hue: -8, limit: 1 },
    { id: "base", at: 0.5, light: 1, white: 0, chroma: 1, hue: 0, limit: 1 },
    { id: "highlight", at: 1, light: 1, white: 0.45, chroma: 1, hue: 5, limit: 1 },
  ] };
  return { id, name, ...template, opacity: 1, colours: [{ id: crypto.randomUUID(), name: colour, colour: "#808080", ramp: seedRamp(template) }] };
}

type Materials = Pick<Doc, "palettes" | "blends"> & Partial<Pick<Doc, "parts">>;
const ownerOf = (doc: Materials, layer: Layer) => doc.parts?.find((p) => p.layers.some((l) => l.id === layer.id));
export const materialOf = (doc: Materials, layer: Layer): Palette => {
  if (!layer.keep || layer.mask) {
    const feature = layer.palette ? undefined : ownerOf(doc, layer);
    const id = layer.palette || feature?.palette;
    return doc.palettes.find((m) => m.id === id) ?? neutral;
  }
  const sits = doc.blends.find((b) => b.id === layer.blendId);
  return keptAs(sits?.blend, sits?.opacity);
};
/** The palette whose colours one offers: itself, or the one it follows. Nothing: it has one look. */
export function rowsOf(doc: Pick<Doc, "palettes">, m: Palette | undefined): Palette | undefined {
  for (let i = 0; m && i < 8; i++) {
    if (m.colours?.length) return m;
    const id: string | undefined = m.follows;
    m = id ? doc.palettes.find((x) => x.id === id) : undefined;
  }
  return undefined;
}
/** Every layer whose colour is chosen for it alone, not for the whole character. */
export const hasOwnColour = (doc: Doc, layer: Layer) => { const m = materialOf(doc, layer); return axisOf(doc, layer) === layer.id && !!m.each; };
/**
 * What a character's colour choice is for: a palette's id, or a layer's where every layer in its palette has its own.
 * Layers with the same one change colour together. Nothing: the layer has one look.
 */
// Imported feature names may share an ID with a palette.
export const featureAxis = (doc: Doc, p: Part) => doc.palettes.some(m => m.id === p.id) ? "feature/" + p.id : p.id;
export function axisOf(doc: Doc, layer: Layer): string | undefined {
  const m = materialOf(doc, layer);
  if (!rowsOf(doc, m)) return undefined;
  if (!layer.palette) {
    const owner = ownerOf(doc, layer);
    if (owner) return featureAxis(doc, owner);
  }
  return m.each ? layer.id : m.id;
}
/** The palette a choice is made in. */
export const paletteFor = (doc: Doc, axis: string): Palette | undefined => {
  const own = doc.palettes.find((m) => m.id === axis);
  if (own) return own;
  const feature = doc.parts.find((p) => featureAxis(doc, p) === axis && p.palette);
  if (feature) return doc.palettes.find((m) => m.id === feature.palette);
  const layer = doc.parts.flatMap((p) => p.layers).find((l) => l.id === axis);
  return layer && materialOf(doc, layer);
};
/** The colours a choice is made from. */
export function listFor(doc: Doc, axis: string): ColourList {
  const rows = rowsOf(doc, paletteFor(doc, axis)) ?? doc.palettes.find((m) => m.colours?.length);
  return { id: rows?.id ?? "", name: rows?.name ?? "", colours: rows?.colours ?? [] };
}
const follows = (doc: Doc, axis: string): string | undefined => { const m = doc.palettes.find((x) => x.id === axis); return m && !m.each && m.follows ? m.follows : undefined; };
const chosen = (doc: Doc, c: Character, axis: string, deep = 0): string | undefined => {
  const to = follows(doc, axis);
  const primary = axis === SKIN && doc.parts.find(p => p.palette === axis);
  if (primary) return c.colours?.[featureAxis(doc,primary)];
  return c.colours?.[axis] ?? (to && deep < 8 ? chosen(doc, c, to, deep + 1) : undefined);
};
/** The colour a character has for a choice; the first where it has none. */
export function colourOf(doc: Doc, c: Character, axis: string): Colour {
  const { colours } = listFor(doc, axis), id = chosen(doc, c, axis);
  return colours.find((x) => x.id === id) ?? colours[0] ?? { id: "", name: "", colour: "#808080" };
}
export const withColour = (c: Character, axis: string, id: string): Character => ({ ...c, colours: { ...c.colours, [axis]: id } });
/** What can be locked to another palette's colour: it is, for as long as the character has none of its own for it. */
export const canLock = (doc: Doc, axis: string | undefined): axis is string => !!axis && !!follows(doc, axis);
export const isLocked = (doc: Doc, c: Character, axis: string): boolean => canLock(doc, axis) && c.colours?.[axis] === undefined;
/** Locked, or let go in the colour it has now, so nothing looks different. */
export const withLock = (doc: Doc, c: Character, axis: string, locked: boolean): Character => {
  if (!locked) return withColour(c, axis, colourOf(doc, c, axis).id);
  const { [axis]: _gone, ...colours } = c.colours ?? {};
  return { ...c, colours };
};
/** A colour picked for a character: on something locked it is picked for what it is locked to, and all that is locked goes with it. */
export const withPicked = (doc: Doc, c: Character, axis: string, id: string, deep = 0): Character => {
  const group = c.links?.find(g => g.includes(axis));
  if (group) {
    const colours = { ...c.colours };
    for (const key of group) if (paletteFor(doc, key) === paletteFor(doc, axis)) colours[key] = id;
    return { ...c, colours };
  }
  const to = follows(doc, axis);
  return to && deep < 8 && isLocked(doc, c, axis) ? withPicked(doc, c, to, id, deep + 1) : withColour(c, axis, id);
};
/** A colour for one choice alone: what is locked to it is let go first, in the colour it has. */
export const withOnly = (doc: Doc, c: Character, axis: string, id: string): Character =>
  withColour(doc.palettes.filter((m) => follows(doc, m.id) === axis && isLocked(doc, c, m.id)).reduce((x, m) => withLock(doc, x, m.id, false), c), axis, id);
/** The choices made once for the whole character that Random and the test characters vary: not what is locked to another, nor what mostly has its first colour. */
export const variedAxes = (doc: Doc): string[] => axesOf(doc).filter((a) => { const m = paletteFor(doc,a); return !!m && !m.usual && !canLock(doc, a); });
/** The ramp a character shows a layer through. `skin`: another skin colour than its own. */
export function layerRamp(doc: Doc, c: Character, layer: Layer, skin?: string) {
  const m = materialOf(doc, layer), axis = axisOf(doc, layer);
  if (!axis) return m === neutral ? GREY : rampOf(m);
  const colour = colourOf(doc, c, axis);
  return rampOf(m, skin && !ownerOf(doc, layer)?.palette && listFor(doc, axis).id === SKIN ? skin : colour.colour, colour.id);
}
export function drawingMaterial(doc: Doc, layer: Layer): Palette {
  const m = materialOf(doc, layer), axis = axisOf(doc, layer);
  return axis ? rampMaterial(m, colourOf(doc, doc.character, axis).id) : m;
}

/** Every colour a palette is had in, each with the choices that take it. */
export function coloursFor(doc: Doc, m: Palette): { colour: Colour; axes: string[] }[] {
  const rows = rowsOf(doc, m);
  if (!rows) return [];
  const axes = axesOf(doc).filter((axis) => paletteFor(doc, axis)?.id === m.id);
  if (!axes.length) axes.push(m.id);
  return rows.colours!.map((colour) => ({ colour, axes }));
}
const withPalettes = (doc: Doc, change: (m: Palette) => Palette): Doc => { const palettes = doc.palettes.map(change); return palettes.some((m, i) => m !== doc.palettes[i]) ? { ...doc, palettes } : doc; };
/** Every choice of colour a kit, or one slot of it, has: the ones for the whole character first, in the palettes' order. */
export function axesOf(doc: Doc, part?: Part): string[] {
  const all = new Set((part ? [part] : doc.parts).flatMap((p) => p.layers.filter((l) => !l.mask).flatMap((l) => axisOf(doc, l) ?? [])));
  return [...doc.palettes.filter((m) => all.has(m.id)).map((m) => m.id), ...[...all].filter((a) => !doc.palettes.some((m) => m.id === a))];
}

// ----- changing the colours -----
/** The kit with one palette's colours changed. */
export const withColours = (doc: Doc, listId: string, change: (colours: Colour[]) => Colour[]): Doc =>
  withPalettes(doc, (m) => (m.id === listId ? { ...m, colours: change(m.colours ?? []).map((c) => c.ramp ? c : { ...c, ramp: seedRamp(m) }) } : m));
export const editColour = (doc: Doc, listId: string, id: string, patch: Partial<Omit<Colour, "id">>): Doc =>
  withColours(doc, listId, (all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
/** A colour's copy, right after it, tuned as it is. */
export const withCopy = (doc: Doc, listId: string, id: string, copy: { id: string; name: string }): Doc =>
  withPalettes(withColours(doc, listId, (all) => all.flatMap((c) => (c.id === id ? [c, { ...structuredClone(c), ...copy }] : [c]))), (m) => tunedAs(m, id, copy.id));
/** Everyone the kit keeps: the one on the canvas, the presets and the test characters. */
export const everyCharacter = (doc: Doc, change: (c: Character) => Character): Doc => ({
  ...doc,
  character: change(doc.character),
  saved: doc.saved.map((s) => ({ ...change(s), id: s.id, name: s.name })),
  ...(doc.cast ? { cast: { ...doc.cast, people: doc.cast.people.map((p) => ({ ...p, character: change(p.character) })) } } : {}),
});
export function withFeaturePalette(doc: Doc, id: string, palette?: string): Doc {
  const part = doc.parts.find(p => p.id === id);
  if (!part || (palette && !doc.palettes.some(m => m.id === palette))) return doc;
  const primary = part.layers.find(l => !l.mask && !l.keep)?.palette;
  const layers = part.layers.map(l => !l.mask && !l.keep && l.palette === primary ? { ...l, palette: "" } : l);
  const next = { ...doc, parts: doc.parts.map(p => p === part ? { ...p, layers, palette } : p) };
  const axis = featureAxis(doc, part);
  return everyCharacter(next, c => unlinkColour(c, axis));
}

export function unlinkColour(c: Character, axis: string): Character {
  const links = c.links?.map(group => group.filter(a => a !== axis)).filter(group => group.length > 1);
  return { ...c, links };
}

/** Join the target group, adopting its current colour. Each member keeps a copy when detached. */
export function linkColour(doc: Doc, c: Character, axis: string, target: string): Character {
  const palette = paletteFor(doc, axis);
  if (!palette || palette !== paletteFor(doc, target) || axis === target) return c;
  const next = unlinkColour(c, axis);
  const group = next.links?.find(g => g.includes(target)) ?? [target];
  const links = [...(next.links ?? []).filter(g => g !== group), [...group, axis]];
  return withPicked(doc, { ...next, links }, target, colourOf(doc, c, target).id);
}

/** Every choice made from a palette's colours, whether or not a layer shows it now. */
const choicesFrom = (doc: Doc, listId: string) => [...new Set([...doc.parts.filter((p) => p.palette === listId).map((p) => featureAxis(doc, p)), ...doc.palettes.filter((m) => !m.each).map((m) => m.id), ...axesOf(doc)])].filter((a) => listFor(doc, a).id === listId);
/** A colour at another place in its list. Who has none picked shows the first: they get the one they showed, so nobody looks different. */
export function withColourAt(doc: Doc, listId: string, id: string, to: number): Doc {
  const all = doc.palettes.find((m) => m.id === listId)?.colours ?? [], its = all.find((c) => c.id === id), rest = all.filter((c) => c.id !== id);
  if (!its) return doc;
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, its);
  if (rest.every((c, i) => c === all[i])) return doc;
  const next = withColours(doc, listId, () => rest), axes = choicesFrom(doc, listId);
  return rest[0] === all[0] ? next : everyCharacter(next, (c) => axes.reduce((x, a) => { const was = colourOf(doc, c, a).id; return colourOf(next, x, a).id === was ? x : withColour(x, a, was); }, c));
}
/** How many characters show a colour: the presets, and the one on the canvas unless it is one of them. */
export function wearersOf(doc: Doc, listId: string, id: string): number {
  const axes = axesOf(doc).filter((a) => listFor(doc, a).id === listId);
  const look = ({ picks, colours, fades }: Character) => JSON.stringify([picks, colours, fades]);
  const all: Character[] = [...(doc.saved.some((s) => look(s) === look(doc.character)) ? [] : [doc.character]), ...doc.saved];
  return all.filter((c) => axes.some((a) => colourOf(doc, c, a).id === id)).length;
}
/** The kit without a colour, and what was tuned on it; who wore it wears `to`. A palette's last colour stays. */
export function withoutColour(doc: Doc, listId: string, id: string, to: string): Doc {
  if ((doc.palettes.find((m) => m.id === listId)?.colours ?? []).length < 2) return doc;
  const axes = choicesFrom(doc, listId);
  // What is locked to another goes on being so.
  const moved = everyCharacter(doc, (c) => axes.reduce((x, a) => (isLocked(doc, c, a) ? x : colourOf(doc, c, a).id === id ? withColour(x, a, to) : x), c));
  return withPalettes(withColours(moved, listId, (all) => all.filter((c) => c.id !== id)), (m) => untuned(m, id));
}
/** A layer is coloured by another palette: where it has a choice of its own, each character keeps its colour if that palette has it too. */
export function withLayerPalette(doc: Doc, layer: Layer, paletteId: string): Doc {
  const next: Doc = { ...doc, parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, palette: paletteId } : l)) })) };
  const now = { ...layer, palette: paletteId }, was = axisOf(doc, layer);
  if (axisOf(next, now) !== layer.id) return next;
  const { colours } = listFor(next, layer.id);
  if (!colours.length) return next;
  return everyCharacter(next, (c) => { const had = was ? colourOf(doc, c, was).colour.toLowerCase() : ""; return withColour(c, layer.id, (colours.find((x) => x.colour.toLowerCase() === had) ?? colours[0]!).id); });
}
/** A layer gets a palette of its own, starting as the one it had with the colours it was offered: nothing looks different. */
export function withOwnPalette(doc: Doc, layer: Layer, id: string, name: string): Doc {
  const m = materialOf(doc, layer), axis = axisOf(doc, layer), was = axis ? listFor(doc, axis).colours : [], colours = was.map((c, i) => ({ ...c, id: `${id}-${i + 1}` }));
  const { follows: _gone, ...rest } = was.reduce((x, c, i) => tunedAs(x, c.id, colours[i]!.id), m);
  const own: Palette = { ...rest, id, name, from: m.from ?? m.id, ...(colours.length ? { colours, each: true as const } : {}) };
  return withLayerPalette({ ...doc, palettes: [...doc.palettes, own] }, layer, id);
}

/**
 * The kit without a palette. Its layers go to `back`, each character keeping its colour where that palette has it too;
 * what followed it gets its colours as its own, so nothing else looks different.
 */
export function withoutPalette(doc: Doc, id: string, back: string): Doc {
  if (id === back || !doc.palettes.some((m) => m.id === id) || !doc.palettes.some((m) => m.id === back)) return doc;
  if (doc.parts.some((p) => p.palette === id)) return doc;
  const freed = doc.palettes.filter((m) => m.follows === id).reduce(withItsOwnColours, doc);
  const moved = itsLayersOf(freed, id).reduce((d, l) => withLayerPalette(d, l, back), freed);
  const gone = itsLayersOf(doc, id).map((l) => l.id);
  // A choice made for the palette itself is nobody's now; one made for a layer stays only where the layer still has its own.
  const stale = [id, ...gone.filter((a) => !moved.parts.some((p) => p.layers.some((l) => l.id === a && axisOf(moved, l) === a)))];
  return everyCharacter({ ...moved, palettes: moved.palettes.filter((m) => m.id !== id) }, (c) => without(c, stale));
}
const itsLayersOf = (doc: Doc, id: string) => doc.parts.flatMap((p) => p.layers).filter((l) => l.palette === id);

/** Things by id, stepped back: the ones the change touched are as they were, the others stay. */
function backTo<T extends { id: string }>(now: readonly T[], after: readonly T[], before: readonly T[]): T[] {
  const find = (list: readonly T[], id: string) => list.find((x) => x.id === id);
  return [...now.flatMap((x) => { const a = find(after, x.id), b = find(before, x.id); return a === b ? [x] : b ? [b] : []; }), ...before.filter((x) => !find(after, x.id) && !find(now, x.id))];
}
/**
 * Undoing a change to the palettes: from how the kit was `after` it to how it was `before`, leaving alone what has
 * changed since. Both are whole kits, which costs nothing: a kit is never changed in place.
 */
export function steppedBack(now: Doc, after: Doc, before: Doc): Doc {
  const layers = (d: Doc) => new Map(d.parts.flatMap((p) => p.layers.map((l) => [l.id, l] as const)));
  const was = layers(before), is = layers(after);
  const back = (c: Character, a: Character | undefined, b: Character | undefined): Character => {
    if (!a || !b) return c;
    const colours = { ...c.colours };
    for (const id of new Set([...Object.keys(a.colours ?? {}), ...Object.keys(b.colours ?? {})])) {
      const x = a.colours?.[id], y = b.colours?.[id];
      if (x === y || c.colours?.[id] !== x) continue;
      if (y === undefined) delete colours[id]; else colours[id] = y;
    }
    return { ...c, colours };
  };
  return {
    ...now,
    palettes: backTo(now.palettes, after.palettes, before.palettes),
    parts: now.parts.map((p) => ({
      ...p,
      ...(["palette"] as const).reduce((fields, key) => {
        const a = after.parts.find((x) => x.id === p.id), b = before.parts.find((x) => x.id === p.id);
        return a && b && a[key] !== b[key] && p[key] === a[key] ? { ...fields, [key]: b[key] } : fields;
      }, {}),
      layers: p.layers.map((l) => {
        const a = is.get(l.id), b = was.get(l.id);
        if (!a || !b) return l;
        return { ...l, ...(a.palette !== b.palette && l.palette === a.palette ? { palette: b.palette } : {}) };
      }),
    })),
    character: back(now.character, after.character, before.character),
    saved: now.saved.map((s) => ({ ...back(s, after.saved.find((x) => x.id === s.id), before.saved.find((x) => x.id === s.id)), id: s.id, name: s.name })),
    ...(now.cast ? { cast: { ...now.cast, people: now.cast.people.map((p, i) => ({ ...p, character: back(p.character, after.cast?.people[i]?.character, before.cast?.people[i]?.character) })) } } : {}),
  };
}

/** A name no colour of the list has. */
export function newColourName(colours: readonly Colour[], name: (n: number) => string): string {
  let n = colours.length + 1;
  while (colours.some((c) => c.name === name(n))) n++;
  return name(n);
}

// ----- a palette freed from the one it follows -----
const itsLayers = (doc: Doc, id: string) => doc.parts.flatMap((p) => p.layers).filter((l) => l.palette === id && !l.keep && !l.mask);
/** The choices characters make in a palette: one, or one a layer. */
const itsAxes = (doc: Doc, m: Palette): string[] => (m.each ? itsLayers(doc, m.id).map((l) => l.id) : [m.id]);
const without = (c: Character, axes: string[]): Character => ({ ...c, colours: Object.fromEntries(Object.entries(c.colours ?? {}).filter(([a]) => !axes.includes(a))) });
/** A palette that follows another gets copies of the colours it was offered, and every character keeps its colour. */
function withItsOwnColours(doc: Doc, m: Palette): Doc {
  const was = rowsOf(doc, m)?.colours ?? [], colours = was.map((c, i) => ({ ...c, id: `${m.id}-${i + 1}` }));
  if (!colours.length) return doc;
  const { colours: _c, follows: _f, ...bare } = m;
  const own: Palette = { ...was.reduce((x, c, i) => tunedAs(x, c.id, colours[i]!.id), bare), colours };
  const next: Doc = { ...doc, palettes: doc.palettes.map((x) => (x.id === m.id ? own : x)) };
  return everyCharacter(next, (c) => itsAxes(doc, m).reduce((x, a) => withColour(x, a, colours[Math.max(0, was.findIndex((w) => w.id === colourOf(doc, c, a).id))]!.id), c));
}
