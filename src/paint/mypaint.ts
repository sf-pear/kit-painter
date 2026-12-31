/**
 * The painterly brushes: one layer painted on with a MyPaint brush (a `.myb` file), by the engine in `engine/`.
 * Greys and see-through edges in, the same out. No screens in here, and nothing that needs a browser.
 */
import type { Pics, StampBrush } from "./stamps";

export type Spot = { x: number; y: number; /** 0–1. */ pressure: number; /** Milliseconds, from any start: some brushes answer to speed. */ time: number; /** −1 to 1. */ tiltX?: number | undefined; tiltY?: number | undefined };
export type StrokeSettings = { /** Diameter in picture pixels. */ size: number; /** 0–1. */ strength: number; /** The grey painted with, 0–255. */ shade: number; /** The upright line strokes are mirrored over. */ mirror?: number | undefined };
export type Changed = { x: number; y: number; w: number; h: number };

/** What paints a stroke on a layer: MyPaint's engine, or the one that stamps pictures (`stamps.ts`). */
export interface Painter {
  begin(layer: Uint8ClampedArray, w: number, h: number, brush: string, s: StrokeSettings, at: Spot): void;
  move(at: Spot): void;
  end(): void;
  changed(): Changed | undefined;
  pixels(): Uint8ClampedArray<ArrayBuffer>;
}

type Raw = {
  memory: { buffer: ArrayBuffer };
  take(n: number): number; give(at: number, n: number): void;
  engine_new(w: number, h: number): number; engine_free(e: number): void;
  pixels(e: number): number; pick(e: number, at: number, n: number): number;
  begin(e: number, size: number, strength: number, shade: number, mirror: number, x: number, y: number, p: number, tx: number, ty: number): void;
  stroke(e: number, x: number, y: number, p: number, tx: number, ty: number, seconds: number): void;
  finish(e: number): void; flush(e: number): number;
};

export class MyPaint implements Painter {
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

/** The brush putting paint down, whatever it does with what is there: to see how wide it is. */
function layingDown(text: string): string {
  const brush = JSON.parse(text) as { settings: Record<string, unknown> };
  for (const name of ["smudge", "eraser", "lock_alpha"]) delete brush.settings[name];
  return JSON.stringify(brush);
}
const SIDE = 320, SIZE = 12;
/** How wide a brush's stroke is for each pixel of the size it is given, or 0 when it leaves nothing. */
export function widthPainted(e: Painter, text: string, pressure: number): number {
  const FROM = 90, TO = 230, layer = new Uint8ClampedArray(SIDE * SIDE * 4);
  const width = (down: boolean) => {
    const spot = (i: number) => { const along = FROM + ((TO - FROM) * i) / 40; return { x: down ? SIDE / 2 : along, y: down ? along : SIDE / 2, pressure, time: i * 8 }; };
    e.begin(layer, SIDE, SIDE, text, { size: SIZE, strength: 1, shade: 60 }, spot(0));
    for (let i = 1; i <= 40; i++) e.move(spot(i));
    e.end(); e.changed();
    const d = e.pixels(), across = new Float64Array(SIDE);
    let all = 0;
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const a = d[(y * SIDE + x) * 4 + 3]!; if (a > 8) { across[down ? x : y]! += a; all += a; } }
    // Without the last stray specks at either side.
    let low = 0, high = SIDE - 1, left = all * 0.004, right = left;
    while (low < high && (left -= across[low]!) >= 0) low++;
    while (high > low && (right -= across[high]!) >= 0) high--;
    return all ? high - low + 1 : 0;
  };
  return Math.max(width(false), width(true)) / SIZE;
}
/**
 * Tries a brush from a file before it is let in. Gives how wide its stroke is for each pixel of the size the engine is
 * given, 0 when it leaves nothing to measure, and `undefined` when it can't be painted with. Measured and not worked
 * out: many scatter or shift their dabs by chance, speed or direction. One that crashes the engine leaves it unusable,
 * so the next gets a new one.
 */
export function testing(fresh: () => MyPaint, pressure = 0.7): (text: string) => number | undefined {
  const layer = new Uint8ClampedArray(SIDE * SIDE * 4);
  let engine: MyPaint | undefined;
  return (text) => {
    try {
      engine ??= fresh();
      engine.begin(layer, SIDE, SIDE, text, { size: SIZE, strength: 1, shade: 60 }, { x: 80, y: 80, pressure: 0.2, time: 0 });
      for (let i = 1; i <= 12; i++) engine.move({ x: 80 + i * 8, y: 80 + i * 8, pressure: i / 12, time: i * 16, tiltX: 0.3, tiltY: -0.2 });
      engine.end(); engine.changed();
      return widthPainted(engine, layingDown(text), pressure);
    } catch { engine = undefined; return undefined; }
  };
}
/** The same for a brush that stamps pictures: `undefined` when there is nothing in them. Measured at full strength, as a faint one is as wide. */
export const testingStamps = (engine: Painter & { use: (brush: StampBrush, pics: Pics) => void }) => (brush: StampBrush, pics: Pics): number | undefined => {
  const { flowBy: _flow, opacityBy: _opacity, paper: _paper, ...shape } = brush;
  engine.use({ ...shape, flow: 1, opacity: 1 }, pics);
  return widthPainted(engine, "", 1) || undefined;
};
