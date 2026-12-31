import { added, mirroredMask, type Box, type Mask, type Point, type Rgba } from "./mask";
import { bentTo, isUntouched, meshOf, putBy, shapeOf, takenBack, twinOf, type Shape } from "./shape";
import { SEEN, thingsIn } from "./snapping";

/**
 * A piece of a picture that is lifted off it, to be moved, scaled, turned and bent. However often its shape changes,
 * the pixels are read once from where they were, so nothing blurs from drag to drag, and without a change the picture
 * is exactly what it was.
 */
export type Pixels = { readonly width: number; readonly height: number; readonly data: Rgba };
/** For a picture that isn't shown where it is kept: from a place on the screen to the place in the picture, and back. */
export type Placing = { from: (x: number, y: number) => Point; to: (x: number, y: number) => Point };
/** Pixels to paint with, on nothing: what was lifted, or copied from another picture. */
export type Cutting = Pixels & { placing?: Placing | undefined; /** Round what can be seen of it, as shown. */ box: Box; /** Round all of it. */ reach: Box; grey: boolean };

/** What the boxes of a cutting are, on one side of an upright line if asked. Nothing: there is nothing on it. */
function measured(px: Pixels, placing?: Placing, side?: { mid: number; left: boolean }): Omit<Cutting, keyof Pixels> | undefined {
  const { width: w, data: d } = px;
  const none = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }), seen = none(), all = none();
  let grey = true;
  for (let i = 3, p = 0; i < d.length; i += 4, p++) {
    const a = d[i]!;
    if (!a) continue;
    const c = p % w, r = (p - c) / w, [x, y] = placing ? placing.to(c + 0.5, r + 0.5) : [c + 0.5, r + 0.5];
    if (side && x < side.mid !== side.left) continue;
    if (grey && (d[i - 3] !== d[i - 2] || d[i - 2] !== d[i - 1])) grey = false;
    for (const b of a > SEEN ? [seen, all] : [all]) { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
  }
  if (all.x1 < all.x0) return undefined;
  const box = (b: typeof all): Box => ({ x: b.x0 - 0.5, y: b.y0 - 0.5, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 });
  return { placing, box: box(seen.x1 < seen.x0 ? all : seen), reach: box(all), grey };
}
export const cuttingOf = (px: Pixels, placing?: Placing): Cutting | undefined => { const its = measured(px, placing); return its && { ...px, ...its }; };

/** A mask as shown, for the picture as it is kept. */
export function keptMask(mask: Mask, w: number, h: number, placing?: Placing): Mask {
  if (!placing) return mask;
  return mask.map((_, p) => {
    const c = p % w, [x, y] = placing.to(c + 0.5, (p - c) / w + 0.5), sx = Math.floor(x), sy = Math.floor(y);
    return sx < 0 || sy < 0 || sx >= w || sy >= h ? 0 : mask[sy * w + sx]!;
  });
}
/** A picture as it is shown. */
export function shownOf(px: Pixels, placing?: Placing): Rgba {
  if (!placing) return px.data;
  const { width: w, height: h } = px, out = new Uint8ClampedArray(px.data.length);
  for (let p = 0; p < w * h; p++) {
    const c = p % w, [x, y] = placing.from(c + 0.5, (p - c) / w + 0.5);
    soft(px, x, y);
    if (got[3]! > 0) { out[p * 4] = got[0]!; out[p * 4 + 1] = got[1]!; out[p * 4 + 2] = got[2]!; out[p * 4 + 3] = got[3]! * 255; }
  }
  return out;
}

/** What was done to a picture, only where it is picked: the rest stays as it was before. The mask is for the picture as it is kept. */
export function within(before: Rgba, after: Rgba, mask: Mask): Rgba {
  const out = new Uint8ClampedArray(after), a = new Uint32Array(before.buffer, before.byteOffset, mask.length), b = new Uint32Array(after.buffer, after.byteOffset, mask.length), to = new Uint32Array(out.buffer);
  for (let p = 0; p < mask.length; p++) {
    const m = mask[p]! / 255;
    if (m === 1 || a[p] === b[p]) continue;
    if (!m) { to[p] = a[p]!; continue; }
    const i = p * 4, was = before[i + 3]! * (1 - m), is = after[i + 3]! * m, all = was + is;
    for (let c = 0; c < 3; c++) out[i + c] = all ? (before[i + c]! * was + after[i + c]! * is) / all : 0;
    out[i + 3] = all;
  }
  return out;
}

/** A picture in two: what a mask picks, and the rest. The mask is as shown; none picks everything. */
export function split(px: Pixels, mask: Mask | undefined, placing?: Placing): { piece: Pixels; rest: Rgba } {
  const { width: w, height: h, data: d } = px, piece = new Uint8ClampedArray(d.length), rest = new Uint8ClampedArray(d.length), kept = mask && keptMask(mask, w, h, placing);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const a = d[i + 3]!;
    if (!a) continue;
    const its = Math.round((a * (kept ? kept[p]! : 255)) / 255);
    for (const [to, k] of [[piece, its], [rest, a - its]] as const) if (k) { to[i] = d[i]!; to[i + 1] = d[i + 1]!; to[i + 2] = d[i + 2]!; to[i + 3] = k; }
  }
  return { piece: { width: w, height: h, data: piece }, rest };
}

/** Cells of the mesh drawn along each side: enough for a curve to look like one. */
const CELLS = 24;
/** How much room round the piece is worked out too, for its soft edge. */
const EDGE = 1.5;
export type Moment = { shape: Shape; under: Rgba; stamped: boolean; mid: number | undefined };
type Area = { x0: number; y0: number; x1: number; y1: number };

export class Piece {
  shape: Shape;
  /** What the picture is now. */
  readonly out: Rgba;
  /** What was changed on it. */
  private drawn: Area | undefined;

  /**
   * `under`: the picture without the piece. `mid`: what is done is done on the other side of that upright line too.
   * `placing`: of the picture it goes on, which can be another than it came from.
   */
  constructor(readonly on: Pixels, private under: Rgba, readonly cut: Cutting, readonly placing?: Placing, public mid?: number, /** It was lifted from here, so without a change it all stays as it was. */ private readonly here = true) {
    this.shape = shapeOf(cut.box);
    this.out = new Uint8ClampedArray(under);
  }

  /** What is there now stays there, and the piece goes on as a copy, by itself. */
  stamp() { this.render(); this.under = new Uint8ClampedArray(this.out); this.stamped = true; this.mid = undefined; this.drawn = undefined; }
  private stamped = false;
  /** How it is, to go back to (`back`). */
  get now(): Moment { return { shape: this.shape, under: this.under, stamped: this.stamped, mid: this.mid }; }
  back({ shape, under, stamped, mid }: Moment) { if (under !== this.under) this.drawn = undefined; this.shape = shape; this.under = under; this.stamped = stamped; this.mid = mid; }
  /** Nothing is different with it. */
  get same() { return this.here && !this.stamped && isUntouched(this.shape); }
  /** What it can line up with: where it was, and every other thing there. */
  things(): Box[] { return [this.cut.box, ...thingsIn(this.under, this.on.width, this.on.height, this.placing?.to)]; }

  /** Brings `out` up to date, and says which part of it changed. `draft`: quicker and a little softer, while it is dragged. */
  render(draft = false): Box | undefined {
    const was = this.drawn;
    if (this.same) {
      this.out.set(this.on.data);
      this.drawn = { x0: 0, y0: 0, x1: this.on.width, y1: this.on.height };
      return { x: 0, y: 0, w: this.on.width, h: this.on.height };
    }
    const w = this.on.width;
    if (was) for (let y = was.y0; y < was.y1; y++) this.out.set(this.under.subarray((y * w + was.x0) * 4, (y * w + was.x1) * 4), (y * w + was.x0) * 4);
    else this.out.set(this.under);
    const a = this.lay(this.shape, false, draft), b = this.mid === undefined ? undefined : this.lay(twinOf(this.shape, this.mid), true, draft);
    this.drawn = [a, b].reduce((x, y) => (!x ? y : !y ? x : { x0: Math.min(x.x0, y.x0), y0: Math.min(x.y0, y.y0), x1: Math.max(x.x1, y.x1), y1: Math.max(x.y1, y.y1) }));
    const all = [was, this.drawn].filter((x) => x !== undefined);
    if (!was) return { x: 0, y: 0, w, h: this.on.height };
    const x0 = Math.min(...all.map((x) => x.x0)), y0 = Math.min(...all.map((x) => x.y0));
    return { x: x0, y: y0, w: Math.max(...all.map((x) => x.x1)) - x0, h: Math.max(...all.map((x) => x.y1)) - y0 };
  }

  private lay(s: Shape, other: boolean, draft: boolean): Area | undefined {
    const { width: w, height: h } = this.on, { placing } = this, from = this.cut.placing?.from, { reach } = this.cut;
    // As far as its paint goes, on its own side.
    const r = other ? { ...reach, x: 2 * this.mid! - reach.x - reach.w } : reach;
    const x0 = r.x - EDGE, y0 = r.y - EDGE, x1 = r.x + r.w + EDGE, y1 = r.y + r.h + EDGE;
    const { box } = s, mesh = meshOf(s), put = s.mesh ? (x: number, y: number) => putBy(s, bentTo(mesh, (x - box.x) / box.w, (y - box.y) / box.h)) : (x: number, y: number) => putBy(s, [x, y]);
    // The corners of its cells, as shown and in the picture it goes on.
    const spots: Point[] = [], area: Area = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) {
      const p = put(x0 + ((x1 - x0) * i) / CELLS, y0 + ((y1 - y0) * j) / CELLS), q = placing ? placing.from(...p) : p;
      spots.push(q);
      area.x0 = Math.min(area.x0, q[0]); area.y0 = Math.min(area.y0, q[1]); area.x1 = Math.max(area.x1, q[0]); area.y1 = Math.max(area.y1, q[1]);
    }
    const room = placing ? 3 : 1;
    area.x0 = Math.max(0, Math.floor(area.x0) - room); area.y0 = Math.max(0, Math.floor(area.y0) - room); area.x1 = Math.min(w, Math.ceil(area.x1) + room); area.y1 = Math.min(h, Math.ceil(area.y1) + room);
    if (area.x1 <= area.x0 || area.y1 <= area.y0) return undefined;
    const brush = { out: this.out, w, cut: this.cut, draft };
    if (s.mesh) {
      const aw = area.x1 - area.x0, map = new Float32Array(aw * (area.y1 - area.y0) * 2).fill(NaN);
      const src = (i: number, j: number): Point => [x0 + ((x1 - x0) * i) / CELLS, y0 + ((y1 - y0) * j) / CELLS];
      for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
        const at = (a: number, b: number) => spots[(j + b) * (CELLS + 1) + i + a]!;
        triangle(map, area, at(0, 0), at(1, 0), at(0, 1), src(i, j), src(i + 1, j), src(i, j + 1));
        triangle(map, area, at(1, 1), at(0, 1), at(1, 0), src(i + 1, j + 1), src(i, j + 1), src(i + 1, j));
      }
      for (let y = area.y0, k = 0; y < area.y1; y++) for (let x = area.x0; x < area.x1; x++, k += 2) {
        const sx = map[k]!, sy = map[k + 1]!;
        if (sx !== sx) continue;
        if (from) { const p = from(sx, sy); laid(brush, x, y, p[0], p[1]); } else laid(brush, x, y, sx, sy);
      }
      return area;
    }
    // Made smaller, each pixel is the middle of several, or thin lines would break up.
    const n = draft ? 1 : Math.min(4, Math.max(1, Math.ceil(1 / Math.min(Math.abs(s.sx), Math.abs(s.sy)) - 0.3)));
    const [ox, oy] = takenBack(s, [0, 0]), [ax, ay] = takenBack(s, [1, 0]), [bx, by] = takenBack(s, [0, 1]);
    const ux = ax - ox, uy = ay - oy, vx = bx - ox, vy = by - oy;
    for (let y = area.y0; y < area.y1; y++) for (let x = area.x0; x < area.x1; x++) {
      if (n === 1) {
        let px = x + 0.5, py = y + 0.5;
        if (placing) { const p = placing.to(px, py); px = p[0]; py = p[1]; }
        let sx = ox + px * ux + py * vx, sy = oy + px * uy + py * vy;
        if (sx < x0 || sx > x1 || sy < y0 || sy > y1) continue;
        if (from) { const p = from(sx, sy); sx = p[0]; sy = p[1]; }
        laid(brush, x, y, sx, sy);
        continue;
      }
      sum[0] = sum[1] = sum[2] = sum[3] = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let px = x + (i + 0.5) / n, py = y + (j + 0.5) / n;
        if (placing) { const p = placing.to(px, py); px = p[0]; py = p[1]; }
        let sx = ox + px * ux + py * vx, sy = oy + px * uy + py * vy;
        if (sx < x0 || sx > x1 || sy < y0 || sy > y1) continue;
        if (from) { const p = from(sx, sy); sx = p[0]; sy = p[1]; }
        soft(this.cut, sx, sy);
        for (let c = 0; c < 3; c++) sum[c]! += got[c]! * got[3]!;
        sum[3]! += got[3]!;
      }
      const a = sum[3]! / (n * n);
      if (a > 0) over(this.out, (y * w + x) * 4, sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!, a);
    }
    return area;
  }
}

/** Lifts what a mask picks off a picture. With `mid`, what is on one side of that line only is taken from the other side too, and both are changed as one. */
export function lift(px: Pixels, mask: Mask | undefined, { placing, mid, copy = false }: { placing?: Placing | undefined; mid?: number | undefined; /** It stays there too. */ copy?: boolean } = {}): Piece | undefined {
  let parts = split(px, mask, placing);
  const whole = measured(parts.piece, placing);
  if (!whole) return undefined;
  const { box } = whole, make = (its: Omit<Cutting, keyof Pixels>, both?: number) => new Piece(px, copy ? px.data : parts.rest, { ...parts.piece, ...its }, placing, both, true);
  if (mid === undefined || copy) return make(whole);
  const crosses = (b: Box) => b.x < mid && b.x + b.w > mid;
  if (mask && !crosses(box)) parts = split(px, added(mask, mirroredMask(mask, px.width, mid)), placing);
  const left = measured(parts.piece, placing, { mid, left: true }), right = measured(parts.piece, placing, { mid, left: false });
  // Something across the line is one thing, and so is what has nothing opposite.
  const apart = left && right && left.reach.x + left.reach.w <= mid - 1 && right.reach.x >= mid + 1;
  if (!apart) { if (mask && !crosses(box)) parts = split(px, mask, placing); return make(whole); }
  const own = box.x + box.w / 2 <= mid ? left : right, twin = own === left ? right : left;
  // The two sides are never quite the same size: both are worked out as far as the bigger one goes.
  const over = { ...twin.reach, x: 2 * mid - twin.reach.x - twin.reach.w }, x = Math.min(own.reach.x, over.x), y = Math.min(own.reach.y, over.y);
  const reach = { x, y, w: Math.max(own.reach.x + own.reach.w, over.x + over.w) - x, h: Math.max(own.reach.y + own.reach.h, over.y + over.h) - y };
  return make({ ...own, reach, grey: left.grey && right.grey }, mid);
}
/** Puts a cutting on a picture as a new piece, where it was on its own. */
export const pasted = (px: Pixels, cut: Cutting, placing?: Placing): Piece => new Piece(px, px.data, cut, placing, undefined, false);

/** Where each pixel of a triangle is read from, put in `map`. */
function triangle(map: Float32Array, area: Area, a: Point, b: Point, c: Point, sa: Point, sb: Point, sc: Point) {
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(det) < 1e-9) return;
  const x0 = Math.max(area.x0, Math.floor(Math.min(a[0], b[0], c[0]) - 0.5)), x1 = Math.min(area.x1, Math.ceil(Math.max(a[0], b[0], c[0]) + 0.5));
  const y0 = Math.max(area.y0, Math.floor(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(area.y1, Math.ceil(Math.max(a[1], b[1], c[1]) + 0.5)), w = area.x1 - area.x0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const px = x + 0.5 - a[0], py = y + 0.5 - a[1];
    const u = (px * (c[1] - a[1]) - (c[0] - a[0]) * py) / det, v = ((b[0] - a[0]) * py - px * (b[1] - a[1])) / det;
    // A hair over the edge, so no pixel falls between two.
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
    const k = ((y - area.y0) * w + x - area.x0) * 2;
    map[k] = sa[0] + (sb[0] - sa[0]) * u + (sc[0] - sa[0]) * v;
    map[k + 1] = sa[1] + (sb[1] - sa[1]) * u + (sc[1] - sa[1]) * v;
  }
}

// Room for one pixel being worked out, so a million of them make no objects: colour, and how solid (0–1).
const got = new Float64Array(4), sum = new Float64Array(4), cx = new Float64Array(4), cy = new Float64Array(4);
function laid({ out, w, cut, draft }: { out: Rgba; w: number; cut: Cutting; draft: boolean }, x: number, y: number, sx: number, sy: number) {
  if (draft) soft(cut, sx, sy); else sharp(cut, sx, sy);
  if (got[3]! > 0) over(out, (y * w + x) * 4, got[0]!, got[1]!, got[2]!, got[3]!);
}
/** Paint over what is there. */
function over(out: Rgba, i: number, r: number, g: number, b: number, a: number) {
  const under = (out[i + 3]! / 255) * (1 - a), all = a + under;
  out[i] = (r * a + out[i]! * under) / all;
  out[i + 1] = (g * a + out[i + 1]! * under) / all;
  out[i + 2] = (b * a + out[i + 2]! * under) / all;
  out[i + 3] = all * 255;
}
/** A pixel read between four. Colour counts for as much as it is solid, so what is see-through never darkens an edge. */
function soft({ width: w, height: h, data: d }: Pixels, x: number, y: number) {
  const ix = Math.floor(x - 0.5), iy = Math.floor(y - 0.5), fx = x - 0.5 - ix, fy = y - 0.5 - iy;
  let r = 0, g = 0, b = 0, a = 0;
  for (let n = 0; n < 4; n++) {
    const px = ix + (n & 1), py = iy + (n >> 1);
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const i = (py * w + px) * 4, k = d[i + 3]! * (n & 1 ? fx : 1 - fx) * (n >> 1 ? fy : 1 - fy);
    if (!k) continue;
    r += d[i]! * k; g += d[i + 1]! * k; b += d[i + 2]! * k; a += k;
  }
  got[3] = a / 255;
  if (a) { got[0] = r / a; got[1] = g / a; got[2] = b / a; }
}
/** A pixel read between sixteen, which keeps it sharp; held between the nearest four, so no halo comes of it. */
function sharp(cut: Cutting, x: number, y: number) {
  const { width: w, height: h, data: d, grey } = cut, ix = Math.floor(x - 0.5), iy = Math.floor(y - 0.5);
  cubic(x - 0.5 - ix, cx);
  cubic(y - 0.5 - iy, cy);
  let a = 0, r = 0, g = 0, b = 0, lowA = 255, highA = 0, lowR = 255, highR = 0, lowG = 255, highG = 0, lowB = 255, highB = 0;
  for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) {
    const px = ix + u - 1, py = iy + v - 1, near = (u === 1 || u === 2) && (v === 1 || v === 2), out = px < 0 || py < 0 || px >= w || py >= h, i = (py * w + px) * 4, its = out ? 0 : d[i + 3]!;
    if (near) { if (its < lowA) lowA = its; if (its > highA) highA = its; }
    if (!its) continue;
    const k = cx[u]! * cy[v]! * its, R = d[i]!;
    a += k; r += k * R;
    if (near) { if (R < lowR) lowR = R; if (R > highR) highR = R; }
    if (grey) continue;
    const G = d[i + 1]!, B = d[i + 2]!;
    g += k * G; b += k * B;
    if (near) { if (G < lowG) lowG = G; if (G > highG) highG = G; if (B < lowB) lowB = B; if (B > highB) highB = B; }
  }
  const solid = Math.min(highA, Math.max(lowA, a));
  got[3] = solid / 255;
  if (!solid) return;
  const held = (sum: number, low: number, high: number) => (a > 0 ? Math.min(high, Math.max(low, sum / a)) : low);
  got[0] = held(r, lowR, highR);
  got[1] = grey ? got[0]! : held(g, lowG, highG);
  got[2] = grey ? got[0]! : held(b, lowB, highB);
}
/** How much each of four pixels in a row counts, `t` of the way from the second to the third (Catmull-Rom). */
function cubic(t: number, out: Float64Array) {
  const t2 = t * t, t3 = t2 * t;
  out[0] = -0.5 * t3 + t2 - 0.5 * t;
  out[1] = 1.5 * t3 - 2.5 * t2 + 1;
  out[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
  out[3] = 0.5 * t3 - 0.5 * t2;
}
