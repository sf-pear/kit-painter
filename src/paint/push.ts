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
   * Drags what is under a round brush, `d` across, from one point to another. `mirror`: the same on the other side of
   * that upright line. Gives back the pixels to `apply`, one box for each side.
   */
  drag(fromX: number, fromY: number, toX: number, toY: number, d: number, soft: number, strength: number, mirror?: number): Box[] {
    // Always fading over the outer half at least, or the paint would tear at the brush's edge.
    const r = Math.max(1.5, d / 2), full = r * 0.5 * (1 - soft), fade = r - full;
    const steps = Math.ceil(Math.hypot(toX - fromX, toY - fromY) / (fade * 0.2));
    if (!steps) return [];
    const sx = (toX - fromX) / steps, sy = (toY - fromY) / steps;
    const around = (x: number, y: number): Box => ({
      x0: Math.max(0, Math.floor(x - r)), y0: Math.max(0, Math.floor(y - r)), x1: Math.min(this.w, Math.ceil(x + r)), y1: Math.min(this.h, Math.ceil(y + r)),
    });
    const both = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
    const weight = (dx: number, dy: number) => {
      const t = Math.min(1, (r - Math.sqrt(dx * dx + dy * dy)) / fade);
      return t <= 0 ? 0 : t * t * (3 - 2 * t);
    };
    const reached: (Box | undefined)[] = [];
    for (let i = 1; i <= steps; i++) {
      const x = fromX + sx * i, y = fromY + sy * i, here = around(x, y);
      const shift = (px: number, py: number): [number, number] => {
        const a = weight(px - x, py - y) * strength;
        if (mirror === undefined) return [-a * sx, -a * sy];
        // Both sides at once: on the line they pull apart evenly, so the middle stays in the middle.
        const b = weight(px - (2 * mirror - x), py - y) * strength, k = 1 / Math.max(1, (a + b) / strength);
        return [(b - a) * sx * k, -(a + b) * sy * k];
      };
      let boxes = [here];
      if (mirror !== undefined) {
        const there = around(2 * mirror - x, y);
        boxes = here.x0 < there.x1 && there.x0 < here.x1 ? [both(here, there)] : [here, there];
      }
      boxes.forEach((box, n) => {
        if (box.x0 >= box.x1 || box.y0 >= box.y1) return;
        this.bend(box, shift, Math.ceil(Math.max(Math.abs(sx), Math.abs(sy))) + 1);
        const was = reached[n];
        reached[n] = was ? both(was, box) : box;
      });
    }
    return reached.filter((b) => b !== undefined);
  }

  /** One small step of the map: a pixel is now read from where the pixel it was dragged from was read. */
  private bend({ x0, y0, x1, y1 }: Box, shift: (x: number, y: number) => [number, number], reach: number) {
    const { w, h, mx, my } = this;
    // The map as it was, with room round it for the furthest look back.
    const ox = Math.max(0, x0 - reach), oy = Math.max(0, y0 - reach), ow = Math.min(w, x1 + reach) - ox, oh = Math.min(h, y1 + reach) - oy;
    const ax = new Float32Array(ow * oh), ay = new Float32Array(ow * oh);
    for (let y = 0; y < oh; y++) {
      const from = (oy + y) * w + ox;
      ax.set(mx.subarray(from, from + ow), y * ow);
      ay.set(my.subarray(from, from + ow), y * ow);
    }
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [dx, dy] = shift(x + 0.5, y + 0.5);
        if (!dx && !dy) continue;
        const fx = Math.min(ow - 1, Math.max(0, x + dx - ox)), fy = Math.min(oh - 1, Math.max(0, y + dy - oy));
        const ix = Math.min(ow - 1, Math.floor(fx)), iy = Math.min(oh - 1, Math.floor(fy)), tx = fx - ix, ty = fy - iy;
        const a = iy * ow + ix, right = ix + 1 < ow ? 1 : 0, down = iy + 1 < oh ? ow : 0;
        const at = (m: Float32Array) => (m[a]! * (1 - tx) + m[a + right]! * tx) * (1 - ty) + (m[a + down]! * (1 - tx) + m[a + down + right]! * tx) * ty;
        const i = y * w + x;
        mx[i] = dx + at(ax);
        my[i] = dy + at(ay);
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
        if (Math.abs(dx) < 0.004 && Math.abs(dy) < 0.004) { for (let n = 0; n < 4; n++) pixels[o + n] = was[o + n]!; continue; }
        // Past the edge of the canvas the edge goes on, so a neck cut off by it stays cut off by it.
        const fx = Math.min(w - 1, Math.max(0, x + dx)), fy = Math.min(h - 1, Math.max(0, y + dy)), ix = Math.floor(fx), iy = Math.floor(fy);
        cubic(fx - ix, cx);
        cubic(fy - iy, cy);
        // Grey counts for as much as it is solid, so see-through pixels never darken an edge.
        let alpha = 0, grey = 0, lowA = 255, highA = 0, lowG = 255, highG = 0;
        for (let v = 0; v < 4; v++) {
          const row = Math.min(h - 1, Math.max(0, iy + v - 1)) * w;
          for (let u = 0; u < 4; u++) {
            const s = (row + Math.min(w - 1, Math.max(0, ix + u - 1))) * 4, a = was[s + 3]!, g = was[s]!, k = cx[u]! * cy[v]! * a;
            alpha += k;
            grey += k * g;
            if (u === 0 || u === 3 || v === 0 || v === 3) continue;
            if (a < lowA) lowA = a;
            if (a > highA) highA = a;
            if (a) { if (g < lowG) lowG = g; if (g > highG) highG = g; }
          }
        }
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
