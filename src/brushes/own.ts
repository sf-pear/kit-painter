/**
 * The brushes opened from files, by set. They are kept in this browser for every kit and never inside one: a brush is a
 * tool for painting, a kit only holds what was painted, and a set belongs to whoever made it, so it isn't passed on with a kit.
 */
import { useSyncExternalStore } from "react";
import type { Pics } from "../paint/stamps";
import { read, remove, write, writeAll } from "../store";
import { withSets, type OwnBrush, type OwnSet } from "./sets";

const KEY = "brushes";
let sets: readonly OwnSet[] = [], byId = new Map<string, OwnBrush>();
const heard = new Set<() => void>();
const show = (to: readonly OwnSet[]) => {
  sets = to;
  byId = new Map(to.flatMap((s) => s.brushes.map((b) => [b.id, b])));
  for (const tell of heard) tell();
};
const kept = async () => (await read<OwnSet[]>(KEY)) ?? [];
void kept().then(show);
const hear = (tell: () => void) => { heard.add(tell); return () => { heard.delete(tell); }; };

export const useOwnSets = () => useSyncExternalStore(hear, () => sets);
export const ownBrush = (id: string) => byId.get(id);
/** Changes them from what is kept now, as another tab may have changed them too. One at a time. */
let last: Promise<void> = Promise.resolve();
export function changeSets(to: (sets: readonly OwnSet[]) => OwnSet[]): Promise<void> {
  const next = last.then(async () => {
    const was = await kept(), now = to(was), stay = new Set(now.flatMap((s) => s.brushes.map((b) => b.id)));
    await write(KEY, now);
    show(now);
    for (const b of was.flatMap((s) => s.brushes)) if (b.stamp && !stay.has(b.id)) { pics.delete(b.id); await remove(picsKey(b.id)); }
  });
  last = next.catch(() => undefined);
  return next;
}
/** Adds what was read. The pictures go in first, so there is never a brush without them. */
export function addSets(found: Parameters<typeof withSets>[1], loose: string): Promise<void> {
  const next = last.then(async () => {
    const more: [string, Pics][] = [], now = withSets(await kept(), found, loose, (id, its) => more.push([picsKey(id), its]));
    await writeAll([...more, [KEY, now]]);
    show(now);
  });
  last = next.catch(() => undefined);
  return next;
}

/** What the brushes that stamp pictures stamp, for the ones used last: a set can have hundreds. */
const pics = new Map<string, Pics>(), MOST = 40;
const picsKey = (id: string) => `brush:${id}`;
/** The brush in hand: its pictures stay, however many others the list shows. */
let inHand: string | undefined;
export const holdPics = (id: string) => { inHand = id; void loadPics(id); };
/** Its pictures, if they are here already. */
export const picsOf = (id: string) => pics.get(id);
/** Fetches a brush's pictures. One that stamps none, or is gone, has none. */
export async function loadPics(id: string): Promise<Pics | undefined> {
  const its = pics.get(id) ?? (byId.get(id)?.stamp ? await read<Pics>(picsKey(id)) : undefined);
  if (!its) return undefined;
  pics.delete(id);
  pics.set(id, its);
  if (pics.size > MOST) for (const old of pics.keys()) if (old !== inHand) { pics.delete(old); break; }
  return its;
}
