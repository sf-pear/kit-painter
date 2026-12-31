import type { Doc } from "./kit";

/**
 * Back and forward: the places one has been, as a browser keeps the pages. Only what is looked at, never the kit
 * itself: that is undo (`src/stepping.ts`). No React here.
 */

/** Where one is. In Kit a feature's page or a kept character's, in Draw an option of a feature, and Build as a whole: it has a Back of its own. */
export type Place<View = unknown> = {
  tab: "kit" | "draw" | "build";
  part: string;
  option?: string | undefined;
  /** Another layer is the same place, but it is gone back to. */
  layer: string;
  /** In Kit: the kept character opened. */
  saved?: string | undefined;
  /** How it was looked at when it was left. */
  view: View;
};
/** The places before this one and after it, the nearest last in each. */
export type Trail<View = unknown> = { back: readonly Place<View>[]; forward: readonly Place<View>[] };
export type Way = keyof Trail;

export const NO_TRAIL: Trail<never> = { back: [], forward: [] };
const MOST = 100;

/** Whether two are one place, however each was looked at. */
export function samePlace(a: Place, b: Place): boolean {
  if (a.tab !== b.tab) return false;
  if (a.tab === "build") return true;
  if (a.tab === "kit") return a.saved === b.saved && (!!a.saved || a.part === b.part);
  return a.part === b.part && a.option === b.option;
}
/** Whether a place is still in the kit. */
export function isThere(doc: Doc, at: Place): boolean {
  if (at.tab === "build") return true;
  if (at.tab === "kit" && at.saved) return doc.saved.some((x) => x.id === at.saved);
  const part = doc.parts.find((p) => p.id === at.part);
  return !!part && (at.tab === "kit" || !at.option || part.options.some((o) => o.id === at.option));
}

/** Somewhere new was gone to, from a place: there is nothing to go forward to any more. */
export const leftFrom = <V>(trail: Trail<V>, from: Place<V>): Trail<V> => ({ back: [...trail.back, from].slice(-MOST), forward: [] });

/** One step back or forward from here: where to, and the trail then. What was deleted is passed over. Nothing: there is nowhere to go. */
export function stepFrom<V>(trail: Trail<V>, here: Place<V>, way: Way, doc: Doc): { to: Place<V>; trail: Trail<V> } | undefined {
  let at = trail[way].length - 1;
  while (at >= 0 && (!isThere(doc, trail[way][at]!) || samePlace(trail[way][at]!, here))) at--;
  const to = trail[way][at];
  if (!to) return undefined;
  const rest = trail[way].slice(0, at);
  return { to, trail: way === "back" ? { back: rest, forward: [...trail.forward, here] } : { back: [...trail.back, here], forward: rest } };
}
