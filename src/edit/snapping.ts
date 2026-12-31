import type { Box, Rgba } from "./mask";

/** Snapping: a piece being moved catches where it lines up with something. A line shows what with. */
export type Line = { /** Upright at x, or level at y. */ x?: number; y?: number; from: number; to: number };

/** The separate things painted, each as a box: the biggest `most` of them. `to`: where a pixel is seen, if not where it is. */
export function thingsIn(px: Rgba, w: number, h: number, to?: (x: number, y: number) => readonly [number, number], most = 24): Box[] {
  const seen = new Uint8Array(w * h), found: { box: Box; n: number }[] = [], todo: number[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || px[start * 4 + 3]! <= SEEN) continue;
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    todo.push(start);
    seen[start] = 1;
    while (todo.length) {
      const p = todo.pop()!, x = p % w, y = (p - x) / w;
      n++;
      const [sx, sy] = to ? to(x + 0.5, y + 0.5) : [x + 0.5, y + 0.5];
      if (sx < x0) x0 = sx;
      if (sx > x1) x1 = sx;
      if (sy < y0) y0 = sy;
      if (sy > y1) y1 = sy;
      const go = (q: number) => { if (!seen[q] && px[q * 4 + 3]! > SEEN) { seen[q] = 1; todo.push(q); } };
      if (x) go(p - 1);
      if (x < w - 1) go(p + 1);
      if (y) go(p - w);
      if (y < h - 1) go(p + w);
    }
    // A speck is nothing to line up with.
    if (n >= 12) found.push({ box: { x: x0 - 0.5, y: y0 - 0.5, w: x1 - x0 + 1, h: y1 - y0 + 1 }, n });
  }
  return found.sort((a, b) => b.n - a.n).slice(0, most).map((f) => f.box);
}
/** Paint fainter than this isn't seen: it is no edge to line up with. */
export const SEEN = 12;

/**
 * How much further to move a box so that it lines up: left with left, middle with middle, bottom with bottom. With
 * `mid`, also as far from that upright line as each thing is on its other side, and on the line itself.
 */
export function snapped(box: Box, things: readonly Box[], reach: number, mid?: number): { dx: number; dy: number; lines: Line[] } {
  const all = mid === undefined ? things : [...things, ...things.map((t) => ({ ...t, x: 2 * mid - t.x - t.w }))];
  const at = (b: Box, k: number) => [b.x + (b.w * k) / 2, b.y + (b.h * k) / 2] as const;
  let dx: number | undefined, dy: number | undefined;
  for (const t of all) for (const k of [0, 1, 2]) {
    const a = at(box, k), b = at(t, k), x = b[0] - a[0], y = b[1] - a[1];
    if (Math.abs(x) <= Math.min(reach, Math.abs(dx ?? Infinity))) dx = x;
    if (Math.abs(y) <= Math.min(reach, Math.abs(dy ?? Infinity))) dy = y;
  }
  if (mid !== undefined) { const x = mid - at(box, 1)[0]; if (Math.abs(x) <= Math.min(reach, Math.abs(dx ?? Infinity))) dx = x; }
  const now = { ...box, x: box.x + (dx ?? 0), y: box.y + (dy ?? 0) }, lines = new Map<string, Line>();
  const line = (key: string, l: Line) => { const was = lines.get(key); lines.set(key, was ? { ...l, from: Math.min(l.from, was.from), to: Math.max(l.to, was.to) } : l); };
  for (const t of all) for (const k of [0, 1, 2]) {
    const a = at(now, k), b = at(t, k);
    if (dx !== undefined && Math.abs(a[0] - b[0]) < 0.01) line(`x${k}`, { x: a[0], from: Math.min(now.y, t.y), to: Math.max(now.y + now.h, t.y + t.h) });
    if (dy !== undefined && Math.abs(a[1] - b[1]) < 0.01) line(`y${k}`, { y: a[1], from: Math.min(now.x, t.x), to: Math.max(now.x + now.w, t.x + t.w) });
  }
  return { dx: dx ?? 0, dy: dy ?? 0, lines: [...lines.values()] };
}
/** An angle turned on to the nearest eighth of a turn, where it is close to one. */
export function snappedAngle(angle: number, reach = 0.05): number {
  const step = Math.PI / 4, near = Math.round(angle / step) * step;
  return Math.abs(angle - near) <= reach ? near : angle;
}
