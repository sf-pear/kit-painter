/**
 * Liquify: drags the paint under the brush. The pixels themselves are never moved twice: the layer as it was before
 * the first push is kept, with a map of where every pixel of the result comes from. Each push changes the map, and
 * the result is read from the original once, so many small pushes stay as sharp as one.
 * No canvas, screens or imports in here, so it can be tested by itself.
 */
type Box = { x0: number; y0: number; x1: number; y1: number };

export class Push {
  /** The result, RGBA: made anew from the original by `apply`. */
  readonly pixels: Uint8ClampedArray;
  private w: number;
  private h: number;
  private was: Uint8ClampedArray;
  /** How far from itself each pixel of the result is read, across and down. */
  private mx: Float32Array;
  private my: Float32Array;

  constructor(pixels: Uint8ClampedArray, w: number, h: number) {
    this.pixels = pixels;
    this.w = w;
    this.h = h;
    this.was = pixels.slice();
    this.mx = new Float32Array(w * h);
    this.my = new Float32Array(w * h);
  }

  /**
   * How far a brush goes in one step: part of the width it fades over, which is the outer half at least, or the paint
   * would tear at the brush's edge. `hurry`: the longest step that still can't fold the paint over itself (that is 2/3).
   */
  static reach(d: number, soft: number, hurry = false) { const r = Math.max(1.5, d / 2); return (r - r * 0.5 * (1 - soft)) * (hurry ? 0.5 : 0.2); }

  /**
   * Drags what is under a round brush, `d` across, from one point to another. `mirror`: the same on the other side of
   * that upright line. Gives back the pixels to `apply`, one box for each side.
   */
  drag(fromX: number, fromY: number, toX: number, toY: number, d: number, soft: number, strength: number, mirror?: number, hurry = false): Box[] {
    const r = Math.max(1.5, d / 2), steps = Math.ceil(Math.hypot(toX - fromX, toY - fromY) / Push.reach(d, soft, hurry) - 1e-6);
    if (!steps) return [];
    const sx = (toX - fromX) / steps, sy = (toY - fromY) / steps;
    const around = (x: number, y: number): Box => ({
      x0: Math.max(0, Math.floor(x - r)), y0: Math.max(0, Math.floor(y - r)), x1: Math.min(this.w, Math.ceil(x + r)), y1: Math.min(this.h, Math.ceil(y + r)),
    });
    const both = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
    const reached: (Box | undefined)[] = [];
    for (let i = 1; i <= steps; i++) {
      const x = fromX + sx * i, y = fromY + sy * i, here = around(x, y);
      let boxes = [here];
      if (mirror !== undefined) {
        const there = around(2 * mirror - x, y);
        boxes = here.x0 < there.x1 && there.x0 < here.x1 ? [both(here, there)] : [here, there];
      }
      boxes.forEach((box, n) => {
        if (box.x0 >= box.x1 || box.y0 >= box.y1) return;
        this.bend(box, x, mirror === undefined ? undefined : 2 * mirror - x, y, r, r * 0.5 * (1 - soft), sx, sy, strength);
        const was = reached[n];
        reached[n] = was ? both(was, box) : box;
      });
    }
    return reached.filter((b) => b !== undefined);
  }

  /** Room for the map as it was, kept from step to step. */
  private ax = new Float32Array(0);
  private ay = new Float32Array(0);

  /**
   * One small step of the map, for a brush at x (and at `mx2`, its mirror image): a pixel is now read from where the
   * pixel it was dragged from was read. Runs for every pixel under the brush, so it makes no objects.
   */
  private bend({ x0, y0, x1, y1 }: Box, cx: number, cx2: number | undefined, cy: number, r: number, full: number, sx: number, sy: number, strength: number) {
    const { w, h, mx, my } = this, reach = Math.ceil(Math.max(Math.abs(sx), Math.abs(sy))) + 1, fade = r - full, r2 = r * r, full2 = full * full;
    // The map as it was, with room round it for the furthest look back.
    const ox = Math.max(0, x0 - reach), oy = Math.max(0, y0 - reach), ow = Math.min(w, x1 + reach) - ox, oh = Math.min(h, y1 + reach) - oy;
    if (this.ax.length < ow * oh) { this.ax = new Float32Array(ow * oh); this.ay = new Float32Array(ow * oh); }
    const { ax, ay } = this;
    for (let y = 0; y < oh; y++) {
      const from = (oy + y) * w + ox;
      ax.set(mx.subarray(from, from + ow), y * ow);
      ay.set(my.subarray(from, from + ow), y * ow);
    }
    for (let y = y0; y < y1; y++) {
      const ry = y + 0.5 - cy, ry2 = ry * ry;
      if (ry2 >= r2) continue;
      for (let x = x0; x < x1; x++) {
        const rx = x + 0.5 - cx, q = rx * rx + ry2;
        let a = 0;
        if (q < full2) a = strength;
        else if (q < r2) { const t = (r - Math.sqrt(q)) / fade; a = t * t * (3 - 2 * t) * strength; }
        let dx = -a * sx, dy = -a * sy;
        if (cx2 !== undefined) {
          const rx2 = x + 0.5 - cx2, q2 = rx2 * rx2 + ry2;
          let b = 0;
          if (q2 < full2) b = strength;
          else if (q2 < r2) { const t = (r - Math.sqrt(q2)) / fade; b = t * t * (3 - 2 * t) * strength; }
          // Both sides at once: on the line they pull apart evenly, so the middle stays in the middle.
          const k = 1 / Math.max(1, (a + b) / strength);
          dx = (b - a) * sx * k;
          dy = -(a + b) * sy * k;
        }
        if (!dx && !dy) continue;
        const fx = Math.min(ow - 1, Math.max(0, x + dx - ox)), fy = Math.min(oh - 1, Math.max(0, y + dy - oy));
        const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
        const at = iy * ow + ix, right = ix + 1 < ow ? 1 : 0, down = iy + 1 < oh ? ow : 0;
        const k00 = (1 - tx) * (1 - ty), k10 = tx * (1 - ty), k01 = (1 - tx) * ty, k11 = tx * ty, i = y * w + x;
        mx[i] = dx + ax[at]! * k00 + ax[at + right]! * k10 + ax[at + down]! * k01 + ax[at + down + right]! * k11;
        my[i] = dy + ay[at]! * k00 + ay[at + right]! * k10 + ay[at + down]! * k01 + ay[at + down + right]! * k11;
      }
    }
  }

  /** Reads the pixels of a box from the original again. */
  apply({ x0, y0, x1, y1 }: Box) {
    const { w, h, was, pixels } = this, cx = new Float64Array(4), cy = new Float64Array(4);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x, o = i * 4, dx = this.mx[i]!, dy = this.my[i]!;
        // What hasn't moved is copied exactly.
        if (Math.abs(dx) < 0.004 && Math.abs(dy) < 0.004) { pixels[o] = was[o]!; pixels[o + 1] = was[o + 1]!; pixels[o + 2] = was[o + 2]!; pixels[o + 3] = was[o + 3]!; continue; }
        // Past the edge of the canvas the edge goes on, so a neck cut off by it stays cut off by it.
        const fx = Math.min(w - 1, Math.max(0, x + dx)), fy = Math.min(h - 1, Math.max(0, y + dy)), ix = Math.floor(fx), iy = Math.floor(fy);
        cubic(fx - ix, cx);
        cubic(fy - iy, cy);
        // Grey counts for as much as it is solid, so see-through pixels never darken an edge.
        const c0 = cx[0]!, c1 = cx[1]!, c2 = cx[2]!, c3 = cx[3]!;
        const u0 = (ix > 0 ? ix - 1 : 0) * 4, u1 = ix * 4, u2 = (ix + 1 < w ? ix + 1 : w - 1) * 4, u3 = (ix + 2 < w ? ix + 2 : w - 1) * 4;
        let alpha = 0, grey = 0;
        for (let v = 0; v < 4; v++) {
          const at = iy + v - 1, row = (at < 0 ? 0 : at < h ? at : h - 1) * w * 4, kv = cy[v]!;
          const k0 = c0 * was[row + u0 + 3]!, k1 = c1 * was[row + u1 + 3]!, k2 = c2 * was[row + u2 + 3]!, k3 = c3 * was[row + u3 + 3]!;
          alpha += kv * (k0 + k1 + k2 + k3);
          grey += kv * (k0 * was[row + u0]! + k1 * was[row + u1]! + k2 * was[row + u2]! + k3 * was[row + u3]!);
        }
        // The four nearest pixels: how solid and how light they are at least and at most.
        const near = iy * w * 4, below = (iy + 1 < h ? iy + 1 : h - 1) * w * 4;
        const n0 = near + u1, n1 = near + u2, n2 = below + u1, n3 = below + u2;
        const a0 = was[n0 + 3]!, a1 = was[n1 + 3]!, a2 = was[n2 + 3]!, a3 = was[n3 + 3]!;
        let lowA = a0, highA = a0, lowG = 255, highG = 0;
        if (a1 < lowA) lowA = a1; else if (a1 > highA) highA = a1;
        if (a2 < lowA) lowA = a2; else if (a2 > highA) highA = a2;
        if (a3 < lowA) lowA = a3; else if (a3 > highA) highA = a3;
        if (a0) { const g = was[n0]!; if (g < lowG) lowG = g; if (g > highG) highG = g; }
        if (a1) { const g = was[n1]!; if (g < lowG) lowG = g; if (g > highG) highG = g; }
        if (a2) { const g = was[n2]!; if (g < lowG) lowG = g; if (g > highG) highG = g; }
        if (a3) { const g = was[n3]!; if (g < lowG) lowG = g; if (g > highG) highG = g; }
        // The sharp filter can overshoot into a halo: held between the four pixels nearest.
        const a = Math.round(Math.min(highA, Math.max(lowA, alpha)));
        const g = a && alpha > 0 ? Math.round(Math.min(highG, Math.max(lowG, grey / alpha))) : a ? lowG : 0;
        pixels[o] = pixels[o + 1] = pixels[o + 2] = g;
        pixels[o + 3] = a;
      }
    }
  }
}

/** How much each of four pixels in a row counts, `t` of the way from the second to the third (Catmull-Rom). */
function cubic(t: number, out: Float64Array) {
  const t2 = t * t, t3 = t2 * t;
  out[0] = -0.5 * t3 + t2 - 0.5 * t;
  out[1] = 1.5 * t3 - 2.5 * t2 + 1;
  out[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
  out[3] = 0.5 * t3 - 0.5 * t2;
}
