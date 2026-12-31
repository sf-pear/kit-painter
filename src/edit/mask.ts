/**
 * Selections: which pixels are picked, and by how much (0–255, so an edge can be soft). Rectangle, lasso and magic
 * wand each make a mask; masks are added, taken away and turned inside out. Plain sums on pixels: nothing in this
 * folder knows of kits, screens or React, so it can become a package of its own (`test/edit.test.mjs` checks it).
 */
export type Point = readonly [x: number, y: number];
export type Box = { x: number; y: number; w: number; h: number };
export type Mask = Uint8Array;
/** Red, green, blue and how solid, for each pixel. */
export type Rgba = Uint8ClampedArray;

/** Picked at least half: what the outline goes round. */
const HALF = 128;

/** The whole pixels from one corner to the other. */
export function boxMask([ax, ay]: Point, [bx, by]: Point, w: number, h: number): Mask {
  const m = new Uint8Array(w * h);
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx))), x1 = Math.min(w, Math.ceil(Math.max(ax, bx)));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by))), y1 = Math.min(h, Math.ceil(Math.max(ay, by)));
  if (x1 > x0) for (let y = y0; y < y1; y++) m.fill(255, y * w + x0, y * w + x1);
  return m;
}

/** How many lines each row of pixels is measured on. */
const LINES = 4;
/** What is inside a loop, closed from its end to its start, with a soft edge. Where it crosses itself is inside too. */
export function loopMask(loop: readonly Point[], w: number, h: number): Mask {
  const m = new Uint8Array(w * h);
  if (loop.length < 3) return m;
  let top = Infinity, end = -Infinity;
  for (const [, y] of loop) { top = Math.min(top, y); end = Math.max(end, y); }
  const row = new Float32Array(w);
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(h, Math.ceil(end)); y++) {
    row.fill(0);
    for (let k = 0; k < LINES; k++) {
      const at = y + (k + 0.5) / LINES, hits: [x: number, way: number][] = [];
      loop.forEach(([x0, y0], i) => {
        const [x1, y1] = loop[(i + 1) % loop.length]!;
        if (y0 <= at !== y1 <= at) hits.push([x0 + ((at - y0) * (x1 - x0)) / (y1 - y0), y1 > y0 ? 1 : -1]);
      });
      hits.sort((a, b) => a[0] - b[0]);
      let turns = 0;
      hits.forEach(([x, way], i) => {
        turns += way;
        const next = hits[i + 1];
        if (!turns || !next) return;
        const a = Math.max(0, x), b = Math.min(w, next[0]);
        for (let px = Math.floor(a); px < b; px++) row[px]! += Math.min(px + 1, b) - Math.max(px, a);
      });
    }
    for (let x = 0; x < w; x++) m[y * w + x] = Math.round((Math.min(LINES, row[x]!) / LINES) * 255);
  }
  return m;
}

/** How far a soft edge is followed outward, in pixels. */
const EDGE = 3;
/**
 * Magic wand: the pixel there and every one joined to it that is like it. `tolerance`: how much each may differ, 0–255.
 * Paint is taken with its soft edge, or moving it would leave a thin line behind.
 */
export function wandMask(px: Rgba, w: number, h: number, x: number, y: number, tolerance: number): Mask {
  const m = new Uint8Array(w * h), sx = Math.floor(x), sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return m;
  const s = (sy * w + sx) * 4, r = px[s]!, g = px[s + 1]!, b = px[s + 2]!, a = px[s + 3]!;
  const tint = (i: number) => Math.max(Math.abs(px[i]! - r), Math.abs(px[i + 1]! - g), Math.abs(px[i + 2]! - b));
  // A colour nobody can see is no difference.
  const like = (p: number) => { const i = p * 4, its = px[i + 3]!; return Math.abs(its - a) <= tolerance && (tint(i) * Math.min(its, a)) / 255 <= tolerance; };
  const near = (p: number, to: (q: number) => void) => { const c = p % w; if (c) to(p - 1); if (c < w - 1) to(p + 1); if (p >= w) to(p - w); if (p < w * (h - 1)) to(p + w); };
  let edge: number[] = [];
  const todo = [sy * w + sx];
  m[todo[0]!] = 255;
  while (todo.length) {
    const p = todo.pop()!;
    let rim = false;
    near(p, (q) => { if (m[q]) return; if (like(q)) { m[q] = 255; todo.push(q); } else rim = true; });
    if (rim) edge.push(p);
  }
  if (!a) return m;
  for (let n = 0; n < EDGE && edge.length; n++) {
    const next: number[] = [];
    for (const p of edge) near(p, (q) => {
      const its = px[q * 4 + 3]!;
      if (m[q] || !its || its >= px[p * 4 + 3]! || (tint(q * 4) * its) / 255 > tolerance) return;
      m[q] = 255;
      next.push(q);
    });
    edge = next;
  }
  return m;
}

export const added = (a: Mask, b: Mask): Mask => a.map((v, i) => Math.max(v, b[i]!));
export const removed = (a: Mask, b: Mask): Mask => a.map((v, i) => Math.min(v, 255 - b[i]!));
export const inverted = (m: Mask): Mask => m.map((v) => 255 - v);
/** The same on the other side of an upright line. */
export function mirroredMask(m: Mask, w: number, mid: number): Mask {
  const out = new Uint8Array(m.length), from = Math.round(2 * mid) - 1;
  for (let i = 0; i < m.length; i++) { const x = i % w, to = from - x; if (to >= 0 && to < w) out[i - x + to] = m[i]!; }
  return out;
}

/** The smallest box round what is picked at all. */
export function boundsOf(m: Mask, w: number): Box | undefined {
  let x0 = w, y0 = Infinity, x1 = -1, y1 = -1;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const x = i % w, y = (i - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    y1 = y;
  }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
export const isPicked = (m: Mask, w: number, [x, y]: Point): boolean => x >= 0 && x < w && y >= 0 && (m[Math.floor(y) * w + Math.floor(x)] ?? 0) >= HALF;

/** The edge of a mask as an SVG path of closed loops, so dashes can run along it. */
export function outlineOf(m: Mask, w: number, h: number): string {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]! >= HALF;
  // Each edge of a pixel goes from corner to corner with the picked side on its right: 0 right, 1 down, 2 left, 3 up.
  const W = w + 1, out = new Map<number, number>();
  const edge = (x: number, y: number, way: number) => { const at = y * W + x; out.set(at, (out.get(at) ?? 0) | (1 << way)); };
  const box = boundsOf(m, w);
  if (!box) return "";
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) edge(x, y, 0);
    if (!on(x + 1, y)) edge(x + 1, y, 1);
    if (!on(x, y + 1)) edge(x + 1, y + 1, 2);
    if (!on(x - 1, y)) edge(x, y + 1, 3);
  }
  const step = [1, W, -1, -W], parts: string[] = [];
  for (const start of out.keys()) {
    while (out.get(start)) {
      let at = start, way = Math.log2(out.get(at)! & -out.get(at)!), path = `M${at % W} ${Math.floor(at / W)}`;
      do {
        const ways = out.get(at)!, next = [(way + 1) % 4, way, (way + 3) % 4].find((d) => ways & (1 << d)) ?? way;
        if (next !== way) path += `L${at % W} ${Math.floor(at / W)}`;
        way = next;
        out.set(at, ways & ~(1 << way));
        at += step[way]!;
      } while (at !== start);
      parts.push(`${path}Z`);
    }
  }
  return parts.join("");
}
