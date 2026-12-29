/**
 * Dodge and burn: one stroke that lightens or darkens the greys already painted. Where the stroke has been is kept
 * as a mask, and the result is always worked out from the greys as they were when it began: crossing your own line
 * doesn't count twice, and rounding never adds up. How see-through a pixel is never changes.
 * No canvas, screens or imports in here, so it can be tested by itself.
 */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export class Retouch {
  readonly pixels: Uint8ClampedArray;
  private w: number;
  private h: number;
  private kind: "dodge" | "burn";
  private strength: number;
  private was: Uint8ClampedArray;
  /** How much of the brush each pixel has had, 0–255: the most of any one stamp. */
  private mask: Uint8Array;

  /** `pixels`: the layer as RGBA, changed in place by `apply`. `strength`, 0–1: how far a stroke goes to white (dodge) or black (burn). */
  constructor(pixels: Uint8ClampedArray, w: number, h: number, kind: "dodge" | "burn", strength: number) {
    this.pixels = pixels;
    this.w = w;
    this.h = h;
    this.kind = kind;
    this.strength = strength;
    this.was = pixels.slice();
    this.mask = new Uint8Array(w * h);
  }

  /** A round stamp, `d` across, fading out as the brush's own tip does. Gives back the pixels it reaches; nothing when it is off the layer. */
  stamp(x: number, y: number, d: number, soft: number): Box | undefined {
    const full = (d / 2) * (1 - soft) * 0.94;
    // The edge is a pixel wide at least, so a tiny brush never falls between pixels.
    const fade = Math.max(1, d / 2 - full), out = (d / 2 + full + fade) / 2;
    const x0 = Math.max(0, Math.floor(x - out)), x1 = Math.min(this.w, Math.ceil(x + out));
    const y0 = Math.max(0, Math.floor(y - out)), y1 = Math.min(this.h, Math.ceil(y + out));
    if (x0 >= x1 || y0 >= y1) return undefined;
    for (let py = y0; py < y1; py++) {
      const dy = py + 0.5 - y;
      for (let px = x0, i = py * this.w + x0; px < x1; px++, i++) {
        const dx = px + 0.5 - x, m = Math.round(Math.min(1, (out - Math.sqrt(dx * dx + dy * dy)) / fade) * 255);
        if (m > this.mask[i]!) this.mask[i] = m;
      }
    }
    return { x0, y0, x1, y1 };
  }

  /** Works the pixels of a box out again. */
  apply({ x0, y0, x1, y1 }: Box) {
    const to = this.kind === "dodge" ? 255 : 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0, i = y * this.w + x0; x < x1; x++, i++) {
        const m = this.mask[i]!, at = i * 4;
        if (!m || !this.was[at + 3]) continue;
        const g = this.was[at]!;
        this.pixels[at] = this.pixels[at + 1] = this.pixels[at + 2] = Math.round(g + (to - g) * (m / 255) * this.strength);
      }
    }
  }
}

/** The box round two. */
export const joined = (a: Box | undefined, b: Box | undefined): Box | undefined =>
  a && b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a ?? b;
