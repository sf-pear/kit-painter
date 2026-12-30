import { folderOf, isBase, wornOf, type Doc, type Part } from "./kit";

/**
 * What the canvas shows while drawing. Only a view: the character still wears what is hidden, and nothing here is
 * kept in the kit. The slot being drawn and the base always show. No React here.
 */
export type Showing = {
  /** Slots and layers hidden by their eye, by id. While only some slots show, just the layers among them count. */
  hidden: ReadonlySet<string>;
  /** Only these slots show, on the base; absent: the whole character. `by`: the slot's id, or the folder, it was asked for on. */
  alone?: { by: string; ids: ReadonlySet<string> } | undefined;
};
export const WHOLE_CHARACTER: Showing = { hidden: new Set() };
/** A folder, told apart from a slot's id. */
export const folderKey = (name: string) => `folder:${name}`;
export const justThis = (id: string): Showing => ({ hidden: new Set(), alone: { by: id, ids: new Set([id]) } });
/** Whether nothing is hidden, or only the slot being drawn shows: which half of the switch is on. */
export const isWhole = (s: Showing) => !s.alone && !s.hidden.size;
export const isJustThis = (s: Showing, drawnId: string) => !!s.alone && s.alone.ids.size === 1 && s.alone.ids.has(drawnId);

const drawnOf = (doc: Doc) => (doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!);
/** The slots and layers that don't show, by id. */
export function unseenOf(doc: Doc, s: Showing): ReadonlySet<string> {
  const drawn = drawnOf(doc), out = new Set<string>();
  for (const p of doc.parts) {
    const stays = p.id === drawn.id || isBase(doc, p);
    if (!stays && (s.alone ? !s.alone.ids.has(p.id) : s.hidden.has(p.id))) out.add(p.id);
    for (const l of p.layers) if (s.hidden.has(l.id) && !(p.id === drawn.id && l.id === doc.layerId)) out.add(l.id);
  }
  return out;
}
/** Whether an eye can be turned off: not on the base, nor on what is being drawn. */
export const canHide = (doc: Doc, p: Part) => !isBase(doc, p) && p.id !== drawnOf(doc).id;

/** Slots' eyes tapped: shown when none of them shows, hidden otherwise. While only some slots show, this adds to them. */
export function withEyes(doc: Doc, s: Showing, ids: readonly string[]): Showing {
  const can = ids.filter((id) => { const p = doc.parts.find((x) => x.id === id); return p && canHide(doc, p); });
  if (!can.length) return s;
  const unseen = unseenOf(doc, s), show = can.every((id) => unseen.has(id));
  const flip = (set: ReadonlySet<string>, add: boolean) => { const next = new Set(set); for (const id of can) if (add) next.add(id); else next.delete(id); return next; };
  return s.alone ? { ...s, alone: { ...s.alone, ids: flip(s.alone.ids, show) } } : { ...s, hidden: flip(s.hidden, !show) };
}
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
  return { hidden: new Set(), alone: { by, ids: new Set(ids) } };
}
/** Another slot to draw on: what shows alone stays when the slot is among it. Otherwise only that slot shows. */
export const drawingOn = (s: Showing, id: string): Showing => (s.alone?.ids.has(id) ? s : justThis(id));
/** The slot to draw on when only a folder is to show: the one already drawn if it is in there, or the front one worn. */
export function drawnIn(doc: Doc, folder: string): Part | undefined {
  const its = doc.parts.filter((p) => folderOf(doc, p) === folder).reverse();
  return its.find((p) => p.id === drawnOf(doc).id) ?? its.find((p) => wornOf(doc.character, p).length) ?? its[0];
}
