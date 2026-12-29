/**
 * The painterly brushes: one layer painted on with a MyPaint brush (a `.myb` file), by the engine in `engine/`.
 * Greys and see-through edges in, the same out. No screens in here, and nothing that needs a browser.
 */
export type Spot = { x: number; y: number; /** 0–1. */ pressure: number; /** Milliseconds, from any start: some brushes answer to speed. */ time: number; /** −1 to 1. */ tiltX?: number | undefined; tiltY?: number | undefined };
export type StrokeSettings = { /** Diameter in picture pixels. */ size: number; /** 0–1. */ strength: number; /** The grey painted with, 0–255. */ shade: number; /** The upright line strokes are mirrored over. */ mirror?: number | undefined };
export type Changed = { x: number; y: number; w: number; h: number };

type Raw = {
  memory: { buffer: ArrayBuffer };
  take(n: number): number; give(at: number, n: number): void;
  engine_new(w: number, h: number): number; engine_free(e: number): void;
  pixels(e: number): number; pick(e: number, at: number, n: number): number;
  begin(e: number, size: number, strength: number, shade: number, mirror: number, x: number, y: number, p: number, tx: number, ty: number): void;
  stroke(e: number, x: number, y: number, p: number, tx: number, ty: number, seconds: number): void;
  finish(e: number): void; flush(e: number): number;
};

export class MyPaint {
  private raw: Raw;
  private engine = 0;
  private w = 0;
  private h = 0;
  private picked = "";
  private time = 0;

  /** `exports` of the built engine (`src/brushes/engine.wasm`), which needs nothing from outside. */
  constructor(exports: unknown) { this.raw = exports as Raw; }

  /** Starts a stroke on a layer: its pixels as they are, straight RGBA. */
  begin(layer: Uint8ClampedArray, w: number, h: number, brush: string, s: StrokeSettings, at: Spot) {
    const { raw } = this;
    if (w !== this.w || h !== this.h) {
      if (this.engine) raw.engine_free(this.engine);
      this.engine = raw.engine_new(w, h);
      this.w = w; this.h = h; this.picked = "";
    }
    if (brush !== this.picked) {
      const text = new TextEncoder().encode(brush), spot = raw.take(text.length);
      new Uint8Array(raw.memory.buffer, spot, text.length).set(text);
      const read = raw.pick(this.engine, spot, text.length);
      raw.give(spot, text.length);
      if (!read) throw new Error("not a MyPaint brush");
      this.picked = brush;
    }
    this.pixels().set(layer);
    this.time = at.time;
    raw.begin(this.engine, s.size, s.strength, s.shade, s.mirror ?? NaN, at.x, at.y, at.pressure, at.tiltX ?? 0, at.tiltY ?? 0);
  }
  move(at: Spot) {
    this.raw.stroke(this.engine, at.x, at.y, at.pressure, at.tiltX ?? 0, at.tiltY ?? 0, Math.max(0, at.time - this.time) / 1000);
    this.time = at.time;
  }
  end() { this.raw.finish(this.engine); }
  /** The box changed since last asked, if any: `pixels` is up to date there. */
  changed(): Changed | undefined {
    const at = this.raw.flush(this.engine), [x, y, w, h] = new Int32Array(this.raw.memory.buffer, at, 4) as unknown as [number, number, number, number];
    return w ? { x, y, w, h } : undefined;
  }
  /** The whole layer. Ask again each time: it moves when the engine takes more memory. */
  pixels(): Uint8ClampedArray<ArrayBuffer> { return new Uint8ClampedArray(this.raw.memory.buffer, this.raw.pixels(this.engine), this.w * this.h * 4); }
}
