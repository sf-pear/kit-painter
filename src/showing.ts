import { folderOf, hasLayer, isOff, keepsShowing, layerFade, wornOf, type Character, type Doc, type Part } from "./kit";
import { axesOf, axisOf, colourOf, listFor } from "./lists";

/**
 * What the canvas shows while drawing. Only a view: the character still wears what is hidden, and nothing here is
 * kept in the kit. The slot being drawn always shows; one in a folder kept showing does until it is hidden itself. No React here.
 */
export type Showing = {
  /** Slots and layers hidden by their eye, by id. While only some slots show, just the layers and the slots kept showing count. */
  hidden: ReadonlySet<string>;
  /** Only these slots show, with the folders kept showing; absent: the whole character. `by`: the slot's id, or the folder, it was asked for on. */
  alone?: { by: string; ids: ReadonlySet<string> } | undefined;
};
export type Preview = "character" | "focus" | "base" | "isolate";

/** Temporary canvas filters. The eyes keep their state even when a preview excludes an item. */
export function previewOf(doc: Doc, showing: Showing, preview: Preview): Showing {
  if (preview === "character" || preview === "focus") return showing;
  const hidden = new Set(showing.hidden);
  for (const p of doc.parts) {
    if (p.id !== doc.partId && (preview === "isolate" || !keepsShowing(doc, p))) hidden.add(p.id);
  }
  return { hidden };
}

export const WHOLE_CHARACTER: Showing = { hidden: new Set() };
/** A folder, told apart from a slot's id. */
export const folderKey = (name: string) => `folder:${name}`;
/** The slots kept showing that are hidden: they stay so while going from slot to slot, until they are shown or the whole character is. */
const keptHidden = (_doc: Doc, s?: Showing): ReadonlySet<string> => s?.hidden ?? new Set();
/** The slots a slot is shown with, of those the kit still has. */
const withOf = (doc: Doc | undefined, id: string): string[] => (doc?.parts.find((p) => p.id === id)?.with ?? []).filter((x) => doc!.parts.some((p) => p.id === x));
/** Only a slot shows, with the slots it is shown with. `doc` and `was`, what shows now: what is kept showing but hidden there stays hidden. */
export const justThis = (id: string, doc?: Doc, was?: Showing): Showing => ({ hidden: doc ? keptHidden(doc, was) : new Set(), alone: { by: id, ids: new Set([id, ...withOf(doc, id)]) } });
/** Whether nothing is hidden, or only the slot being drawn shows: which half of the switch is on. */
export const isWhole = (s: Showing) => !s.alone && !s.hidden.size;
export const isJustThis = (s: Showing, drawnId: string, doc?: Doc) => !!s.alone && s.alone.ids.has(drawnId) && s.alone.ids.size === 1 + withOf(doc, drawnId).length;

const drawnOf = (doc: Doc) => (doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!);
/** The slots and layers that don't show, by id. */
export function unseenOf(doc: Doc, s: Showing): ReadonlySet<string> {
  const drawn = drawnOf(doc), out = new Set<string>();
  for (const p of doc.parts) {
    const off = s.hidden.has(p.id) || !!(s.alone && !keepsShowing(doc, p) && !s.alone.ids.has(p.id));
    if (off && p.id !== drawn.id) out.add(p.id);
    for (const l of p.layers) if (s.hidden.has(l.id) && !(p.id === drawn.id && l.id === doc.layerId)) out.add(l.id);
  }
  return out;
}
/** Whether an eye can be turned off: not on what is being drawn. */
export const canHide = (doc: Doc, p: Part) => p.id !== drawnOf(doc).id;

/** Slots' eyes tapped: shown when none of them shows, hidden otherwise. While only some slots show, this adds to them. */
export function withEyes(doc: Doc, s: Showing, ids: readonly string[]): Showing {
  const can = ids.filter((id) => { const p = doc.parts.find((x) => x.id === id); return p && canHide(doc, p); });
  if (!can.length) return s;
  const unseen = unseenOf(doc, s), show = can.every((id) => unseen.has(id));
  const flip = (set: ReadonlySet<string>, which: readonly string[], add: boolean) => { const next = new Set(set); for (const id of which) if (add) next.add(id); else next.delete(id); return next; };
  if (!s.alone) return { ...s, hidden: flip(s.hidden, can, !show) };
  // What is kept showing shows with whatever shows alone, so it is hidden by itself.
  const keeps = new Set(doc.parts.filter((p) => keepsShowing(doc, p)).map((p) => p.id)), kept = can.filter((id) => keeps.has(id)), rest = can.filter((id) => !keeps.has(id));
  return { hidden: flip(s.hidden, kept, !show), alone: { ...s.alone, ids: flip(s.alone.ids, rest, show) } };
}
/** Everything kept showing hidden, or shown again. */
export const withKeptEyes = (doc: Doc, s: Showing): Showing => withEyes(doc, s, doc.parts.filter((p) => keepsShowing(doc, p) && wornOf(doc.character, p).length).map((p) => p.id));
/** A layer's eye tapped. */
export function withLayerEye(s: Showing, id: string): Showing {
  const hidden = new Set(s.hidden);
  if (!hidden.delete(id)) hidden.add(id);
  return { ...s, hidden };
}
/** Show only a slot, or a folder; asked for again, everything is back. */
export function showOnly(doc: Doc, s: Showing, what: Part | string): Showing {
  const by = typeof what === "string" ? folderKey(what) : what.id;
  if (s.alone?.by === by) return { hidden: s.hidden };
  const ids = typeof what === "string" ? doc.parts.filter((p) => folderOf(p) === what).map((p) => p.id) : [what.id];
  return { hidden: keptHidden(doc, s), alone: { by, ids: new Set(ids) } };
}
/** The slot to draw on when only a folder is to show: the one already drawn if it is in there, or the front one worn. */
export function drawnIn(doc: Doc, folder: string): Part | undefined {
  const its = doc.parts.filter((p) => folderOf(p) === folder).reverse();
  return its.find((p) => p.id === drawnOf(doc).id) ?? its.find((p) => wornOf(doc.character, p).length) ?? its[0];
}

/** Whether a character has something on that takes its colour from a choice. One that is only remembered (makeup, with none on) isn't seen. */
const showsChoice = (doc: Doc, c: Character, axis: string) =>
  doc.parts.some((p) => p.layers.some((l) => !l.mask && axisOf(doc, l) === axis && !isOff(c, l) && layerFade(c, p, l) > 0 && wornOf(c, p).some((o) => hasLayer(l, o))));
/** How many characters show a colour: the presets, and the one on the canvas unless it is one of them. */
export function wearersOf(doc: Doc, listId: string, id: string): number {
  const axes = axesOf(doc).filter((a) => listFor(doc, a).id === listId);
  const look = ({ picks, colours, fades }: Character) => JSON.stringify([picks, colours, fades]);
  const all: Character[] = [...(doc.saved.some((s) => look(s) === look(doc.character)) ? [] : [doc.character]), ...doc.saved];
  return all.filter((c) => axes.some((a) => colourOf(doc, c, a).id === id && showsChoice(doc, c, a))).length;
}
