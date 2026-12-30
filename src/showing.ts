import { folderOf, isBase, wornOf, type Doc, type Part } from "./kit";

/**
 * What the canvas shows while drawing. Only a view: the character still wears what is hidden, and nothing here is
 * kept in the kit. The slot being drawn always shows; the base does until it is hidden itself. No React here.
 */
export type Showing = {
  /** Slots and layers hidden by their eye, by id. While only some slots show, just the layers and the base among them count. */
  hidden: ReadonlySet<string>;
  /** Only these slots show, on the base; absent: the whole character. `by`: the slot's id, or the folder, it was asked for on. */
  alone?: { by: string; ids: ReadonlySet<string> } | undefined;
};
export const WHOLE_CHARACTER: Showing = { hidden: new Set() };
/** A folder, told apart from a slot's id. */
export const folderKey = (name: string) => `folder:${name}`;
/** The base slots hidden: they stay so while going from slot to slot, until they are shown or the whole character is. */
const baseHidden = (doc: Doc, s?: Showing): ReadonlySet<string> => new Set(doc.base.filter((id) => s?.hidden.has(id)));
/** `doc` and `was`, what shows now: a base hidden there stays hidden. */
export const justThis = (id: string, doc?: Doc, was?: Showing): Showing => ({ hidden: doc ? baseHidden(doc, was) : new Set(), alone: { by: id, ids: new Set([id]) } });
/** Whether nothing is hidden, or only the slot being drawn shows: which half of the switch is on. */
export const isWhole = (s: Showing) => !s.alone && !s.hidden.size;
export const isJustThis = (s: Showing, drawnId: string) => !!s.alone && s.alone.ids.size === 1 && s.alone.ids.has(drawnId);

const drawnOf = (doc: Doc) => (doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!);
/** The slots and layers that don't show, by id. */
export function unseenOf(doc: Doc, s: Showing): ReadonlySet<string> {
  const drawn = drawnOf(doc), out = new Set<string>();
  for (const p of doc.parts) {
    const off = s.alone && !isBase(doc, p) ? !s.alone.ids.has(p.id) : s.hidden.has(p.id);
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
  // The base shows with whatever shows alone, so it is hidden by itself.
  const base = can.filter((id) => doc.base.includes(id)), rest = can.filter((id) => !doc.base.includes(id));
  return { hidden: flip(s.hidden, base, !show), alone: { ...s.alone, ids: flip(s.alone.ids, rest, show) } };
}
/** The base hidden, or shown again. */
export const withBase = (doc: Doc, s: Showing): Showing => withEyes(doc, s, doc.parts.filter((p) => isBase(doc, p) && wornOf(doc.character, p).length).map((p) => p.id));
/** A layer's eye tapped. */
export function withLayerEye(s: Showing, id: string): Showing {
  const hidden = new Set(s.hidden);
  if (!hidden.delete(id)) hidden.add(id);
  return { ...s, hidden };
}
/** Show only a slot, or a folder; asked for again, everything is back. */
export function showOnly(doc: Doc, s: Showing, what: Part | string): Showing {
  const by = typeof what === "string" ? folderKey(what) : what.id;
  if (s.alone?.by === by) return WHOLE_CHARACTER;
  const ids = typeof what === "string" ? doc.parts.filter((p) => folderOf(doc, p) === what).map((p) => p.id) : [what.id];
  return { hidden: baseHidden(doc, s), alone: { by, ids: new Set(ids) } };
}
/** Another slot to draw on: what shows alone stays when the slot is among it. Otherwise only that slot shows. */
export const drawingOn = (doc: Doc, s: Showing, id: string): Showing => (s.alone?.ids.has(id) ? s : justThis(id, doc, s));
/** The slot to draw on when only a folder is to show: the one already drawn if it is in there, or the front one worn. */
export function drawnIn(doc: Doc, folder: string): Part | undefined {
  const its = doc.parts.filter((p) => folderOf(doc, p) === folder).reverse();
  return its.find((p) => p.id === drawnOf(doc).id) ?? its.find((p) => wornOf(doc.character, p).length) ?? its[0];
}
