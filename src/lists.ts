/**
 * The kit's palettes, as the screens ask about them. A colour is an id, a name and a colour, and characters keep the id: a
 * colour changed in its palette changes on everyone who wears it. A character's choices are kept by what they are for:
 * a palette's id (one choice for the whole character), or a layer's (a palette where every layer has its own).
 * No screens in here, and nothing imported from kit.ts but types: kit.ts builds on this.
 */
import { DEFAULT_MATERIALS, keptAs, rampOf, type Palette, type Tone } from "./paint/ramp";
import { tunedAs, untuned } from "./paint/tuning";
import type { Character, Doc, Layer, Part } from "./kit";

export type Colour = Tone;
/** The colours to choose from, and the palette they are kept in. */
export type ColourList = { id: string; name: string; colours: Colour[] };
/** The palette the skin-aware blends and the test characters' tones look at, where the kit has one by this id. */
export const SKIN = "skin";

// ----- which colour a layer is in -----
/** The palette a layer is coloured by; a layer that keeps its colours has one of its own. */
export const materialOf = (doc: Pick<Doc, "palettes" | "blends">, layer: Layer): Palette => {
  if (!layer.keep || layer.mask) return doc.palettes.find((m) => m.id === layer.palette) ?? doc.palettes[0]!;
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
export const hasOwnColour = (doc: Doc, layer: Layer) => { const m = materialOf(doc, layer); return !!m.each && !!rowsOf(doc, m); };
/**
 * What a character's colour choice is for: a palette's id, or a layer's where every layer in its palette has its own.
 * Layers with the same one change colour together. Nothing: the layer has one look.
 */
export function axisOf(doc: Doc, layer: Layer): string | undefined {
  const m = materialOf(doc, layer);
  return !rowsOf(doc, m) ? undefined : m.each ? layer.id : m.id;
}
/** The palette a choice is made in. */
export const paletteFor = (doc: Doc, axis: string): Palette | undefined => {
  const own = doc.palettes.find((m) => m.id === axis);
  if (own) return own;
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
/** The palette a choice is locked to, when it can be. */
export const lockedTo = (doc: Doc, axis: string): Palette | undefined => { const to = follows(doc, axis); return to ? doc.palettes.find((m) => m.id === to) : undefined; };
export const isLocked = (doc: Doc, c: Character, axis: string): boolean => canLock(doc, axis) && c.colours?.[axis] === undefined;
/** Locked, or let go in the colour it has now, so nothing looks different. */
export const withLock = (doc: Doc, c: Character, axis: string, locked: boolean): Character => {
  if (!locked) return withColour(c, axis, colourOf(doc, c, axis).id);
  const { [axis]: _gone, ...colours } = c.colours ?? {};
  return { ...c, colours };
};
/** A colour picked for a character: on something locked it is picked for what it is locked to, and all that is locked goes with it. */
export const withPicked = (doc: Doc, c: Character, axis: string, id: string, deep = 0): Character => {
  const to = follows(doc, axis);
  return to && deep < 8 && isLocked(doc, c, axis) ? withPicked(doc, c, to, id, deep + 1) : withColour(c, axis, id);
};
/** A colour for one choice alone: what is locked to it is let go first, in the colour it has. */
export const withOnly = (doc: Doc, c: Character, axis: string, id: string): Character =>
  withColour(doc.palettes.filter((m) => follows(doc, m.id) === axis && isLocked(doc, c, m.id)).reduce((x, m) => withLock(doc, x, m.id, false), c), axis, id);
/** The choices made once for the whole character that Random and the test characters vary: not what is locked to another, nor what mostly has its first colour. */
export const variedAxes = (doc: Doc): string[] => axesOf(doc).filter((a) => { const m = doc.palettes.find((x) => x.id === a); return !!m && !m.usual && !canLock(doc, a); });
/** The ramp a character shows a layer through. `skin`: another skin colour than its own. */
export function layerRamp(doc: Doc, c: Character, layer: Layer, skin?: string) {
  const m = materialOf(doc, layer), axis = axisOf(doc, layer);
  if (!axis) return rampOf(m);
  const colour = colourOf(doc, c, axis);
  return rampOf(m, skin && listFor(doc, axis).id === SKIN ? skin : colour.colour, colour.id);
}
/** Every colour a palette is had in, each with the choices that take it. */
export function coloursFor(doc: Doc, m: Palette): { colour: Colour; axes: string[] }[] {
  const rows = rowsOf(doc, m);
  if (!rows) return [];
  const axes = m.each ? doc.parts.flatMap((p) => p.layers).filter((l) => l.palette === m.id && !l.keep && !l.mask).map((l) => l.id) : [m.id];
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
  withPalettes(doc, (m) => (m.id === listId ? { ...m, colours: change(m.colours ?? []) } : m));
export const editColour = (doc: Doc, listId: string, id: string, patch: Partial<Omit<Colour, "id">>): Doc =>
  withColours(doc, listId, (all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
/** A colour's copy, right after it, tuned as it is. */
export const withCopy = (doc: Doc, listId: string, id: string, copy: { id: string; name: string }): Doc =>
  withPalettes(withColours(doc, listId, (all) => all.flatMap((c) => (c.id === id ? [c, { ...c, ...copy }] : [c]))), (m) => tunedAs(m, id, copy.id));
/** Everyone the kit keeps: the one on the canvas, the presets and the test characters. */
const everyCharacter = (doc: Doc, change: (c: Character) => Character): Doc => ({
  ...doc,
  character: change(doc.character),
  saved: doc.saved.map((s) => ({ ...change(s), id: s.id, name: s.name })),
  ...(doc.cast ? { cast: { ...doc.cast, people: doc.cast.people.map((p) => ({ ...p, character: change(p.character) })) } } : {}),
});
/** Every choice made from a palette's colours, whether or not a layer shows it now. */
const choicesFrom = (doc: Doc, listId: string) => [...new Set([...doc.palettes.filter((m) => !m.each).map((m) => m.id), ...axesOf(doc)])].filter((a) => listFor(doc, a).id === listId);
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
  const freed = doc.palettes.filter((m) => m.follows === id).reduce((d, m) => withColoursFrom(d, m.id, "own"), doc);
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

// ----- a palette's two settings -----
/** The palettes one can follow: the others that have colours of their own. */
export const canFollow = (doc: Pick<Doc, "palettes">, id: string): Palette[] => doc.palettes.filter((m) => m.id !== id && !!m.colours?.length);
/** Where a palette's colours are from: `own`, `none` (one look), or the id of the palette it follows. */
export const coloursFrom = (m: Palette): string => (m.colours?.length ? "own" : m.follows ?? "none");
const itsLayers = (doc: Doc, id: string) => doc.parts.flatMap((p) => p.layers).filter((l) => l.palette === id && !l.keep && !l.mask);
/** The choices characters make in a palette: one, or one a layer. */
const itsAxes = (doc: Doc, m: Palette): string[] => (m.each ? itsLayers(doc, m.id).map((l) => l.id) : [m.id]);
const without = (c: Character, axes: string[]): Character => ({ ...c, colours: Object.fromEntries(Object.entries(c.colours ?? {}).filter(([a]) => !axes.includes(a))) });
const sameHex = (colours: readonly Colour[], hex: string | undefined) => colours.find((x) => x.colour.toLowerCase() === hex?.toLowerCase());
/**
 * A palette's colours come from elsewhere. `own`: it gets copies of the ones it was offered, and every character keeps
 * its colour. Another palette's id: it follows that one, its own colours go, and a character keeps its colour where the
 * other palette has the same one. `none`: it has one look. `name`: what a first colour is called where there was none.
 */
export function withColoursFrom(doc: Doc, id: string, to: string, name = ""): Doc {
  const m = doc.palettes.find((x) => x.id === id);
  if (!m || coloursFrom(m) === to || (to !== "own" && to !== "none" && !canFollow(doc, id).some((x) => x.id === to))) return doc;
  const was = rowsOf(doc, m)?.colours ?? [], axes = itsAxes(doc, m);
  const { colours: _c, follows: _f, ...bare } = m;
  const put = (next: Palette): Doc => ({ ...doc, palettes: doc.palettes.map((x) => (x.id === id ? next : x)) });
  if (to === "own") {
    const colours = was.length ? was.map((c, i) => ({ ...c, id: `${id}-${i + 1}` })) : [{ id: `${id}-1`, name, colour: "#808080" }];
    const next = put({ ...was.reduce((x, c, i) => tunedAs(x, c.id, colours[i]!.id), bare), colours });
    return everyCharacter(next, (c) => axes.reduce((x, a) => withColour(x, a, colours[Math.max(0, was.findIndex((w) => w.id === colourOf(doc, c, a).id))]!.id), c));
  }
  const plain = (m.colours ?? []).reduce((x, c) => untuned(x, c.id), bare);
  if (to === "none") return everyCharacter(put(plain), (c) => without(c, axes));
  const next = put({ ...plain, follows: to }), rows = rowsOf(next, next.palettes.find((x) => x.id === id))?.colours ?? [];
  return everyCharacter(next, (c) => axes.reduce((x, a) => {
    const same = was.length ? sameHex(rows, colourOf(doc, c, a).colour) : undefined, free = without(x, [a]);
    // Left with no choice of its own where that already shows the same: it then goes with what it follows.
    return !same || colourOf(next, free, a).id === same.id ? free : withColour(free, a, same.id);
  }, c));
}
/** The palette whose colours one can share: the one it follows, or the one its kind follows from the start (eyebrows: hair). */
export function sharesWith(doc: Pick<Doc, "palettes">, m: Palette): Palette | undefined {
  const id = m.follows ?? DEFAULT_MATERIALS.find((x) => x.id === (m.from ?? m.id))?.follows;
  return id && id !== m.id ? doc.palettes.find((x) => x.id === id) : undefined;
}
/**
 * Colours of its own for a palette that had another's: the ones its kind starts with, where it has any (hair: its
 * browns), or else copies of what it showed.
 */
export function withOwnColours(doc: Doc, id: string, name = ""): Doc {
  const m = doc.palettes.find((x) => x.id === id), next = withColoursFrom(doc, id, "own", name);
  const start = m && DEFAULT_MATERIALS.find((x) => x.id === (m.from ?? m.id))?.colours;
  if (!m || next === doc || !start?.length) return next;
  const colours = start.map((c, i) => ({ ...c, id: `${id}-${i + 1}` })), had = next.palettes.find((x) => x.id === id)!.colours!;
  return everyCharacter({ ...next, palettes: next.palettes.map((x) => (x.id === id ? { ...x, colours } : x)) },
    (c) => itsAxes(doc, m).reduce((x, a) => withColour(x, a, colours[Math.max(0, had.findIndex((h) => h.id === x.colours?.[a])) % colours.length]!.id), c));
}
/** One colour for the whole character, or one for each layer: every character goes on showing what it did (the first layer's, where they differed). */
export function withEach(doc: Doc, id: string, each: boolean): Doc {
  const m = doc.palettes.find((x) => x.id === id);
  if (!m || !!m.each === each) return doc;
  const { each: _e, ...bare } = m, to: Palette = each ? { ...bare, each: true } : bare;
  const next: Doc = { ...doc, palettes: doc.palettes.map((x) => (x.id === id ? to : x)) };
  const from = itsAxes(doc, m), axes = itsAxes(next, to);
  if (!rowsOf(doc, m) || !from.length) return next;
  // What follows this palette has nothing to go with once every layer has its own: it keeps the colour it shows.
  const led = doc.palettes.filter((x) => x.id !== id && !x.each && rowsOf(doc, x)?.id === rowsOf(doc, m)?.id).map((x) => x.id);
  return everyCharacter(next, (c) => {
    const had = colourOf(doc, c, from[0]!).id, free = without(c, [...from, ...axes]);
    const own = axes.reduce((x, a) => (colourOf(next, x, a).id === had ? x : withColour(x, a, had)), free);
    return led.reduce((x, a) => { const was = colourOf(doc, c, a).id; return colourOf(next, x, a).id === was ? x : withColour(x, a, was); }, own);
  });
}
