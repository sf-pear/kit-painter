/**
 * Colour-preserving RGBA smudge/blend tool: works identically on full-colour (`Keep colours`) and greyscale layers.
 * Carries a premultiplied RGBA sample along the stroke and softly blends it into pixels under the brush with
 * smooth Gaussian falloff — dragging from transparent into art feathers edges; dragging across tones blends them.
 * No screens or React in here.
 */
import type { Box } from "./retouch";

export class Smudge {
  private carry: [Float32Array | null, Float32Array | null] = [null, null];
  private carrySize: [number, number] = [0, 0];

  constructor(private data: Uint8ClampedArray, private w: number, private h: number) {}

  /** One smudge dab at `(cx, cy)` on side `slot` (0 = main, 1 = mirror). Returns the changed box. */
  dab(slot: 0 | 1, cx: number, cy: number, diameter: number, soft: number, flow: number): Box | undefined {
    const r = Math.max(0.5, diameter / 2);
    const side = Math.max(1, Math.ceil(r) * 2 + 1);
    const half = side >> 1;
    const ix = Math.round(cx), iy = Math.round(cy);

    const x0 = Math.max(0, ix - half), x1 = Math.min(this.w, ix - half + side);
    const y0 = Math.max(0, iy - half), y1 = Math.min(this.h, iy - half + side);
    if (x0 >= x1 || y0 >= y1) return undefined;

    // First dab (or size changed): sample the canvas into the carry buffer (premultiplied RGBA).
    if (!this.carry[slot] || this.carrySize[slot] !== side) {
      const buf = new Float32Array(side * side * 4);
      for (let by = 0; by < side; by++) {
        const sy = iy - half + by;
        if (sy < 0 || sy >= this.h) continue;
        for (let bx = 0; bx < side; bx++) {
          const sx = ix - half + bx;
          if (sx < 0 || sx >= this.w) continue;
          const si = (sy * this.w + sx) * 4, bi = (by * side + bx) * 4;
          const a = this.data[si + 3]! / 255;
          buf[bi] = (this.data[si]! / 255) * a;
          buf[bi + 1] = (this.data[si + 1]! / 255) * a;
          buf[bi + 2] = (this.data[si + 2]! / 255) * a;
          buf[bi + 3] = a;
        }
      }
      this.carry[slot] = buf;
      this.carrySize[slot] = side;
      return undefined;
    }

    const buf = this.carry[slot]!;
    const core = (1 - soft) * 0.85;
    const span = Math.max(0.05, 1 - core);
    const mixAmt = Math.min(0.95, Math.max(0.05, flow * 0.78));
    // How quickly the carry buffer refreshes from the canvas underneath (keeps blending smooth & natural).
    const pickup = 0.28;

    for (let y = y0; y < y1; y++) {
      const by = y - (iy - half);
      const dy = (y + 0.5 - cy) / r;
      for (let x = x0; x < x1; x++) {
        const dx = (x + 0.5 - cx) / r;
        const dist = Math.hypot(dx, dy);
        if (dist >= 1) continue;
        let w = 1;
        if (dist > core) {
          const t = (dist - core) / span;
          // Smooth bell falloff
          w = (1 - t) * (1 - t) * (1 + 2 * t);
          if (soft > 0.3) w *= 1 - t * 0.45 * soft;
        }
        const m = w * mixAmt;
        const si = (y * this.w + x) * 4, bi = (by * side + (x - (ix - half))) * 4;
        const da = this.data[si + 3]! / 255;
        const dr = (this.data[si]! / 255) * da;
        const dg = (this.data[si + 1]! / 255) * da;
        const db = (this.data[si + 2]! / 255) * da;

        const cr = buf[bi]!, cg = buf[bi + 1]!, cb = buf[bi + 2]!, ca = buf[bi + 3]!;
        const na = da + (ca - da) * m;
        const nr = dr + (cr - dr) * m;
        const ng = dg + (cg - dg) * m;
        const nb = db + (cb - db) * m;

        if (na > 0.002) {
          this.data[si] = Math.min(255, Math.max(0, Math.round((nr / na) * 255)));
          this.data[si + 1] = Math.min(255, Math.max(0, Math.round((ng / na) * 255)));
          this.data[si + 2] = Math.min(255, Math.max(0, Math.round((nb / na) * 255)));
          this.data[si + 3] = Math.min(255, Math.max(0, Math.round(na * 255)));
        } else {
          this.data[si] = this.data[si + 1] = this.data[si + 2] = this.data[si + 3] = 0;
        }

        // Refresh carry buffer slightly from the blended canvas
        buf[bi] = cr + (nr - cr) * pickup;
        buf[bi + 1] = cg + (ng - cg) * pickup;
        buf[bi + 2] = cb + (nb - cb) * pickup;
        buf[bi + 3] = ca + (na - ca) * pickup;
      }
    }
    return { x0, y0, x1, y1 };
  }
}
