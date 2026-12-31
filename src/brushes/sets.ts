/** What can be done to the sets of brushes opened from files. No screens in here. */
import { madeWidth, strokeWidth } from "./settings";
import type { ReadSet } from "./reading";

export type OwnBrush = { id: `own:${string}`; name: string; text: string; /** How wide a stroke it starts with. */ size: number; mouse: number; /** Its measured width, for each pixel of the size given to the engine. */ wide: number };
export type OwnSet = { id: string; name: string; brushes: OwnBrush[] };

/** How hard a mouse or finger presses with them, as the app's own dry and airy brushes: files don't say. */
const MOUSE = 0.7;

/** With what was read from files: a set of the same name gets the brushes it hasn't got. `loose`: the set for brushes opened on their own. */
export function withSets(sets: readonly OwnSet[], found: readonly ReadSet[], loose: string): OwnSet[] {
  const out = sets.map((s) => ({ ...s, brushes: [...s.brushes] }));
  for (const { name = loose, brushes } of found) {
    let set = out.find((s) => s.name === name);
    if (!set) out.push(set = { id: crypto.randomUUID(), name, brushes: [] });
    for (const { name, text, wide: measured } of brushes) {
      if (set.brushes.some((b) => b.name === name && b.text === text)) continue;
      const wide = Math.max(0.1, measured || strokeWidth(text, 12, MOUSE) / 12 || 1);
      set.brushes.push({ id: `own:${crypto.randomUUID()}`, name, text, mouse: MOUSE, wide, size: madeWidth(text, wide) });
    }
  }
  return out;
}
export const withSetNamed = (sets: readonly OwnSet[], id: string, name: string) => sets.map((s) => (s.id === id ? { ...s, name } : s));
export const withoutSet = (sets: readonly OwnSet[], id: string) => sets.filter((s) => s.id !== id);
export const withBrushNamed = (sets: readonly OwnSet[], id: string, name: string) => sets.map((s) => ({ ...s, brushes: s.brushes.map((b) => (b.id === id ? { ...b, name } : b)) }));
/** A set goes with its last brush. */
export const withoutBrush = (sets: readonly OwnSet[], id: string) => sets.map((s) => ({ ...s, brushes: s.brushes.filter((b) => b.id !== id) })).filter((s) => s.brushes.length);
