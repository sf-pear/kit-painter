import type { Point } from "../edit/mask";
import type { Placing } from "../edit/piece";
import { carriedFrom, type Carry } from "./snap";

/** The shoulders made wider or narrower, coming in between two heights (parts of the canvas). */
export type Widened = { by: number; band: { start: number; end: number } };

/**
 * Where a layer that isn't shown as it is stored is: lashes carried to the eyes worn, and layers widened with the
 * build. The same sums as the shader's (`tone-map.ts`), and the way back. Nothing: it is shown where it is.
 */
export function placingOf(w: number, h: number, carry?: Carry, widened?: Widened): Placing | undefined {
  if (!carry && !widened?.by) return undefined;
  const wide = (y: number) => {
    if (!widened) return 1;
    const { start, end } = widened.band, t = Math.min(1, Math.max(0, (y / h - start) / Math.max(1e-6, end - start)));
    return 1 + widened.by * t * t * (3 - 2 * t);
  };
  // For each column stored, the column it is shown in: looked up, as every pixel asks.
  const shown = carry && new Float32Array(w + 1);
  if (carry && shown) {
    const mid = w >> 1;
    for (let s = 0; s <= w; s++) {
      let a = s < mid ? 0 : mid, b = s < mid ? mid - 1 : w - 1;
      const first = a, last = b, at = (x: number) => carriedFrom(carry, x, 0)[0];
      if (s <= at(a)) { shown[s] = first + s - at(first); continue; }
      if (s >= at(b)) { shown[s] = last + s - at(last); continue; }
      for (let n = 0; n < 20; n++) { const m = (a + b) / 2; if (at(m) < s) a = m; else b = m; }
      shown[s] = (a + b) / 2;
    }
  }
  return {
    from: (x, y): Point => { const at = (x - w / 2) / wide(y) + w / 2; return carry ? carriedFrom(carry, at, y) : [at, y]; },
    to: (x, y): Point => {
      let sx = x, sy = y;
      if (carry && shown) {
        const c = Math.min(w, Math.max(0, x)), i = Math.min(w - 1, Math.floor(c));
        sx = shown[i]! + (shown[i + 1]! - shown[i]!) * (c - i) + x - c;
        // What is taken off the height on the way there is put back.
        sy = y - carriedFrom(carry, sx, 0)[1];
      }
      return [(sx - w / 2) * wide(sy) + w / 2, sy];
    },
  };
}
