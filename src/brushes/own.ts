/**
 * The brushes opened from files, by set. They are kept in this browser for every kit and never inside one: a brush is a
 * tool for painting, a kit only holds what was painted, and a set belongs to whoever made it, so it isn't passed on with a kit.
 */
import { useSyncExternalStore } from "react";
import { read, write } from "../store";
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
  const next = last.then(async () => { const now = to(await kept()); await write(KEY, now); show(now); });
  last = next.catch(() => undefined);
  return next;
}
export const addSets = (found: Parameters<typeof withSets>[1], loose: string) => changeSets((now) => withSets(now, found, loose));
