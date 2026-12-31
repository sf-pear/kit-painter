/** What can be done to the sets of brushes opened from files. No screens in here. */
import { madeWidth, strokeWidth } from "./settings";
import type { Pics } from "../paint/stamps";
import type { ReadSet } from "./reading";

export type OwnBrush = { id: `own:${string}`; name: string; /** A `.myb`, or the settings of one that stamps pictures (`StampBrush`). */ text: string; /** It stamps pictures: they are kept on their own (`own.ts`), and this tells one brush's from another's. */ stamp?: string; /** How wide a stroke it starts with. */ size: number; mouse: number; /** Its measured width, for each pixel of the size given to the engine. */ wide: number };
export type OwnSet = { id: string; name: string; brushes: OwnBrush[] };

/** How hard a mouse or finger presses with them, as the app's own dry and airy brushes: files don't say. */
const MOUSE = 0.7;

/** A short number for what is in the pictures, the same for the same ones. */
function sumOf({ tips, paper }: Pics): string {
  let n = 2166136261;
  for (const p of paper ? [...tips, paper] : tips) { n = Math.imul(n ^ p.w, 16777619) ^ p.h; for (const v of p.alpha) n = Math.imul(n ^ v, 16777619); }
  return (n >>> 0).toString(36);
}

/** With what was read from files: a set of the same name gets the brushes it hasn't got. `loose`: the set for brushes opened on their own. */
export function withSets(sets: readonly OwnSet[], found: readonly ReadSet[], loose: string, /** Told the pictures of each new brush. */ keep: (id: string, pics: Pics) => void = () => undefined): OwnSet[] {
  const out = sets.map((s) => ({ ...s, brushes: [...s.brushes] }));
  for (const { name = loose, brushes } of found) {
    let set = out.find((s) => s.name === name);
    if (!set) out.push(set = { id: crypto.randomUUID(), name, brushes: [] });
    for (const { name, text, wide: measured, pics, size } of brushes) {
      const stamp = pics && sumOf(pics);
      if (set.brushes.some((b) => b.name === name && b.text === text && b.stamp === stamp)) continue;
      if (pics) {
        const id = `own:${crypto.randomUUID()}` as const, wide = Math.max(0.1, measured || 1);
        keep(id, pics);
        set.brushes.push({ id, name, text, stamp: stamp!, mouse: 1, wide, size: Math.round(Math.min(300, Math.max(3, (size ?? 30) * wide))) });
        continue;
      }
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
