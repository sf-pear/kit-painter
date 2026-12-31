import { isPlain, levelsTable, type Levels } from "./levels";
import type { MyPaint } from "./mypaint";
import { Push } from "./push";
import { Retouch, joined, type Box } from "./retouch";
import { Smudge } from "./smudge";

/**
 * One painted layer: soft-edged, kept as grey + see-through (the colour comes later, from a ramp).
 * A stroke is a row of round stamps whose size follows the pen's pressure. No screens or React in here.
 */
export type Brush = {
  /** Mirror: every stamp is also made on the other side of this upright line (x in picture pixels). */
  mirror?: number | undefined;
  /** Paint adds, erase takes away, dodge and burn lighten and darken what is there, smudge blends RGBA pixels, push drags it along (liquify). */
  kind: "paint" | "erase" | "dodge" | "burn" | "smudge" | "push";
  /** Diameter in picture pixels at full pressure. */
  size: number;
  /** 0 = a crisp edge, 1 = fading out from the middle. */
  soft: number;
  /** 0–1: how much one pass lays down. */
  strength: number;
  /** The grey painted with, 0 (deepest shadow) – 255 (highlight). */
  shade: number;
  /** Paint in this colour (red, green, blue, 0–255) in place of the grey: for a layer that keeps its colours. */
  colour?: readonly [number, number, number] | undefined;
  /** Paint with a MyPaint brush (a `.myb` file's text) in place of the round one. */
  myPaint?: { engine: MyPaint; text: string } | undefined;
};
/** What a pen says besides where it is and how hard it presses: when (milliseconds), and its tilt (−1 to 1). */
export type PenMore = { time: number; tiltX: number; tiltY: number };

const TIP = 128;
/** Liquify: how many long steps the picture may be behind the pen. */
const MOST_BEHIND = 6;

function makeTip(shade: number, soft: number, colour?: readonly [number, number, number]): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = TIP;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(TIP / 2, TIP / 2, 0, TIP / 2, TIP / 2, TIP / 2);
  const rgb = colour ? colour.join(",") : `${shade},${shade},${shade}`;
  const core = (1 - soft) * 0.94;
  g.addColorStop(0, `rgba(${rgb},1)`);
  if (core > 0.01) g.addColorStop(core, `rgba(${rgb},1)`);
  if (soft > 0.05) {
    // Smooth Gaussian-like bell falloff that fills the brush circle naturally while feathering smoothly to zero.
    const span = 1 - core;
    g.addColorStop(core + span * 0.40, `rgba(${rgb},${(1 - soft * 0.35).toFixed(3)})`);
    g.addColorStop(core + span * 0.70, `rgba(${rgb},${(1 - soft * 0.75).toFixed(3)})`);
    g.addColorStop(core + span * 0.90, `rgba(${rgb},${(1 - soft * 0.95).toFixed(3)})`);
  }
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TIP, TIP);
  return c;
}

/** A copy of a grey picture with every grey swapped for another. */
export function mapped(picture: HTMLCanvasElement, table: Uint8Array): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = picture.width;
  c.height = picture.height;
  const ctx = c.getContext("2d")!, data = picture.getContext("2d")!.getImageData(0, 0, c.width, c.height), d = data.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = table[d[i]!]!;
  ctx.putImageData(data, 0, 0);
  return c;
}
/** Turns pixels grey: only how light each is stays, which is all a ramp reads. */
function toGrey(data: ImageData): ImageData {
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.round(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
  return data;
}
/** A grey copy of a picture. */
export function greyed(picture: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = picture.width;
  c.height = picture.height;
  c.getContext("2d")!.putImageData(toGrey(picture.getContext("2d")!.getImageData(0, 0, c.width, c.height)), 0, 0);
  return c;
}
export const pngOf = (canvas: HTMLCanvasElement): Promise<Blob> => new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));

export class Surface {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stroke: { brush: Brush; tip: HTMLCanvasElement; x: number; y: number; p: number; left: number; /** A MyPaint stroke in a colour: the layer before it, and what is shown. */ tinted?: { under: ImageData; out: ImageData; colour: readonly [number, number, number] } | undefined; /** Dodge and burn: the layer being worked out again, and what changed on each side since it was last shown. */ retouch?: { on: Retouch; image: ImageData; here?: Box | undefined; there?: Box | undefined } | undefined; smudge?: { on: Smudge; image: ImageData } | undefined } | undefined;

  /** Liquify: the drawing as it was before the first push, kept from push to push so none of them blurs the last. */
  private pushed: { on: Push; image: ImageData } | undefined;
  /** Where the liquify brush still has to go: `work` takes it there. */
  private ahead: { x: number; y: number; p: number }[] = [];

  constructor(readonly w: number, readonly h: number) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    // Kept in memory, not on the graphics card: every stroke reads the whole layer back, which is slow from there.
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  /** The layer as it is now, to go back to later (`restore`). */
  snapshot() { this.work(Infinity); return this.ctx.getImageData(0, 0, this.w, this.h); }
  restore(data: ImageData) { this.settle(); this.ctx.putImageData(data, 0, 0); }
  /** What was pushed is the drawing now: the next push starts from it. For anything else that changes the layer. */
  settle() { this.work(Infinity); this.pushed = undefined; }

  /**
   * Brings the picture up to date with the stroke: once for each frame shown, however many times the pen moved.
   * Liquify stops after `ms` and says whether there is more to do, so a big brush falls behind the pen and catches
   * up, and never holds up the app. Anything that reads or changes the layer first finishes it all.
   */
  work(ms: number): boolean {
    const s = this.stroke;
    if (!s) return false;
    if (s.brush.myPaint) { this.showMyPaint(s.brush.myPaint.engine); return false; }
    if (s.brush.kind !== "push" || !this.pushed) { this.showRetouch(); return false; }
    if (!this.ahead.length) return false;
    const { on, image } = this.pushed, { size, soft, strength, mirror } = s.brush, until = performance.now() + ms;
    const boxes: (Box | undefined)[] = [];
    // How far behind the pen is. Too far, and it cuts the corner to where the pen was more lately.
    const longest = Push.reach(size * (0.15 + 0.85 * this.ahead.at(-1)!.p), soft, true);
    let behind = 0;
    for (let i = this.ahead.length - 1; i > 0; i--) {
      behind += Math.hypot(this.ahead[i]!.x - this.ahead[i - 1]!.x, this.ahead[i]!.y - this.ahead[i - 1]!.y);
      if (behind > longest * MOST_BEHIND) { this.ahead.splice(0, i); break; }
    }
    const hurry = behind > longest * 2;
    do {
      const next = this.ahead[0]!, d = size * (0.15 + 0.85 * next.p), step = Push.reach(d, soft, hurry), far = Math.hypot(next.x - s.x, next.y - s.y);
      // A pen says where it is every pixel or so: points far closer than a step are passed over for the next one.
      if (far < step * 0.5 && this.ahead.length > 1) { this.ahead.shift(); continue; }
      const f = far > step ? step / far : 1, x = s.x + (next.x - s.x) * f, y = s.y + (next.y - s.y) * f;
      on.drag(s.x, s.y, x, y, d, soft, strength, mirror, hurry).forEach((box, i) => { boxes[i] = joined(boxes[i], box); });
      s.x = x; s.y = y; s.p = next.p;
      if (f === 1) this.ahead.shift();
    } while (this.ahead.length && performance.now() < until);
    for (const box of boxes) {
      if (!box) continue;
      on.apply(box);
      this.ctx.putImageData(image, 0, 0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    }
    return this.ahead.length > 0;
  }
  /** Liquify still has some way to go. */
  get busy() { return this.ahead.length > 0; }
  /** The stroke was never meant: what is left of it isn't done. */
  forget() { this.ahead = []; }

  private stamp(x: number, y: number, p: number) {
    const s = this.stroke!;
    const d = Math.max(1, s.brush.size * (0.15 + 0.85 * p));
    if (s.smudge) {
      const { on, image } = s.smudge;
      const b0 = on.dab(0, x, y, d, s.brush.soft, s.brush.strength);
      if (b0) this.ctx.putImageData(image, 0, 0, b0.x0, b0.y0, b0.x1 - b0.x0, b0.y1 - b0.y0);
      if (s.brush.mirror !== undefined && Math.abs(x - s.brush.mirror) >= 0.5) {
        const b1 = on.dab(1, 2 * s.brush.mirror - x, y, d, s.brush.soft, s.brush.strength);
        if (b1) this.ctx.putImageData(image, 0, 0, b1.x0, b1.y0, b1.x1 - b1.x0, b1.y1 - b1.y0);
      }
      return;
    }
    if (s.retouch) {
      const { on } = s.retouch;
      s.retouch.here = joined(s.retouch.here, on.stamp(x, y, d, s.brush.soft));
      if (s.brush.mirror !== undefined) s.retouch.there = joined(s.retouch.there, on.stamp(2 * s.brush.mirror - x, y, d, s.brush.soft));
      return;
    }
    this.ctx.globalAlpha = s.brush.strength;
    this.ctx.drawImage(s.tip, x - d / 2, y - d / 2, d, d);
    // Where the two sides would land on each other (on the line itself) one stamp is enough.
    if (s.brush.mirror !== undefined && Math.abs(x - s.brush.mirror) >= 0.5) this.ctx.drawImage(s.tip, 2 * s.brush.mirror - x - d / 2, y - d / 2, d, d);
  }

  /** Puts what the MyPaint brush changed on the layer. */
  private showMyPaint(engine: MyPaint) {
    const box = engine.changed();
    if (!box) return;
    const tinted = this.stroke?.tinted;
    if (!tinted) { this.ctx.putImageData(new ImageData(engine.pixels(), this.w, this.h), 0, 0, box.x, box.y, box.w, box.h); return; }
    // The engine painted the stroke alone, on nothing: it is laid over the layer as it was, in the colour.
    const laid = engine.pixels(), { under, out, colour: [r, g, b] } = tinted, u = under.data, o = out.data;
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let i = (y * this.w + box.x) * 4, end = i + box.w * 4; i < end; i += 4) {
        const a = laid[i + 3]! / 255, ua = (u[i + 3]! / 255) * (1 - a), all = a + ua;
        if (all <= 0) { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 0; continue; }
        o[i] = (r * a + u[i]! * ua) / all; o[i + 1] = (g * a + u[i + 1]! * ua) / all; o[i + 2] = (b * a + u[i + 2]! * ua) / all; o[i + 3] = all * 255;
      }
    }
    this.ctx.putImageData(out, 0, 0, box.x, box.y, box.w, box.h);
  }

  begin(brush: Brush, x: number, y: number, p: number, more?: PenMore) {
    if (brush.kind === "push") {
      if (!this.pushed) { const image = this.snapshot(); this.pushed = { on: new Push(image.data, this.w, this.h), image }; }
      this.stroke = { brush, tip: this.canvas, x, y, p, left: 0 };
      this.ahead = [];
      return;
    }
    this.settle();
    if (brush.myPaint) {
      const { engine, text } = brush.myPaint;
      const under = this.snapshot(), colour = brush.kind === "paint" ? brush.colour : undefined;
      engine.begin(colour ? new Uint8ClampedArray(under.data.length) : under.data, this.w, this.h, text, colour ? { ...brush, shade: 255 } : brush, { x, y, pressure: p, time: 0, ...more });
      this.stroke = { brush, tip: this.canvas, x, y, p, left: 0, ...(colour ? { tinted: { under, out: new ImageData(new Uint8ClampedArray(under.data), this.w, this.h), colour } } : {}) };
      return;
    }
    const image = brush.kind === "dodge" || brush.kind === "burn" || brush.kind === "smudge" ? this.snapshot() : undefined;
    this.stroke = {
      brush, tip: brush.kind === "smudge" ? this.canvas : makeTip(brush.shade, brush.soft, brush.kind === "paint" ? brush.colour : undefined), x, y, p, left: 0,
      retouch: image && (brush.kind === "dodge" || brush.kind === "burn") ? { on: new Retouch(image.data, this.w, this.h, brush.kind, brush.strength), image } : undefined,
      smudge: image && brush.kind === "smudge" ? { on: new Smudge(image.data, this.w, this.h), image } : undefined,
    };
    this.ctx.globalCompositeOperation = brush.kind === "erase" ? "destination-out" : "source-over";
    this.stamp(x, y, p);
    this.showRetouch();
  }

  /** Puts what dodge or burn changed on the layer: only the boxes it reached. */
  private showRetouch() {
    const r = this.stroke?.retouch;
    if (!r) return;
    for (const box of [r.here, r.there]) {
      if (!box) continue;
      r.on.apply(box);
      this.ctx.putImageData(r.image, 0, 0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    }
    r.here = r.there = undefined;
  }

  /** The pen went on. Only the round brush shows at once: the rest waits for `work`. */
  move(x: number, y: number, p: number, more?: PenMore) {
    const s = this.stroke;
    if (!s) return;
    if (s.brush.myPaint) {
      s.brush.myPaint.engine.move({ x, y, pressure: p, time: 0, ...more });
      return;
    }
    if (s.brush.kind === "push") { this.ahead.push({ x, y, p }); return; }
    const dist = Math.hypot(x - s.x, y - s.y);
    if (dist === 0) return;
    // Stamps sit a small part of the brush's width apart, so the line is even whatever the speed of the hand.
    let at = s.left;
    for (;;) {
      const f = at / dist;
      if (f > 1) break;
      const p1 = s.p + (p - s.p) * f;
      this.stamp(s.x + (x - s.x) * f, s.y + (y - s.y) * f, p1);
      at += Math.max(0.5, s.brush.size * (0.15 + 0.85 * p1) * 0.08);
    }
    s.left = at - dist;
    s.x = x; s.y = y; s.p = p;
  }

  end() {
    this.stroke?.brush.myPaint?.engine.end();
    this.work(Infinity);
    this.stroke = undefined;
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = "source-over";
  }

  clear() { this.settle(); this.ctx.clearRect(0, 0, this.w, this.h); }

  private trace(loop: readonly (readonly [number, number])[]) {
    this.ctx.beginPath();
    loop.forEach(([x, y], i) => (i ? this.ctx.lineTo(x, y) : this.ctx.moveTo(x, y)));
    this.ctx.closePath();
  }
  /** Adds what another layer has inside a loop (a lasso), where it is. */
  takeInside(loop: readonly (readonly [number, number])[], from: CanvasImageSource) {
    this.settle();
    this.ctx.save();
    this.trace(loop);
    this.ctx.clip();
    this.ctx.drawImage(from, 0, 0);
    this.ctx.restore();
  }
  /** Takes away what is inside a loop. */
  cutInside(loop: readonly (readonly [number, number])[]) {
    this.settle();
    this.ctx.save();
    this.ctx.globalCompositeOperation = "destination-out";
    this.trace(loop);
    this.ctx.fill();
    this.ctx.restore();
  }

  /** Puts a picture in (a saved one, or one brought in), stretched to the layer's size. */
  load(picture: CanvasImageSource) {
    this.clear();
    this.ctx.drawImage(picture, 0, 0, this.w, this.h);
  }

  /** Puts a picture in at a place and size of its own (a drawing kept when the canvas changes size). */
  place(picture: CanvasImageSource, x: number, y: number, w: number, h: number) {
    this.clear();
    this.ctx.drawImage(picture, x, y, w, h);
  }

  /**
   * Brings a picture in from outside: fitted inside the layer with its proportions kept, and turned grey
   * unless it is to `keep` its colours.
   */
  bringIn(picture: CanvasImageSource, pw: number, ph: number, keep = false) {
    this.clear();
    const k = Math.min(this.w / pw, this.h / ph);
    this.ctx.drawImage(picture, (this.w - pw * k) / 2, (this.h - ph * k) / 2, pw * k, ph * k);
    if (!keep) this.turnGrey();
  }
  turnGrey() { this.restore(toGrey(this.snapshot())); }
  /** Whether anything on it is more than grey. */
  get hasColour(): boolean {
    const d = this.snapshot().data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! >= 8 && (d[i] !== d[i + 1] || d[i] !== d[i + 2])) return true;
    return false;
  }

  /** The box round everything painted, in pixels, or nothing when the layer is empty. */
  bounds(): { x: number; y: number; w: number; h: number } | undefined {
    const d = this.snapshot().data;
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0, i = 3; y < this.h; y++) {
      for (let x = 0; x < this.w; x++, i += 4) {
        if (d[i]! < 8) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  png(): Promise<Blob> { return pngOf(this.canvas); }
  /** The picture with levels put on for good, for a file that goes elsewhere. */
  baked(levels: Levels | undefined): HTMLCanvasElement { return levels && !isPlain(levels) ? mapped(this.canvas, levelsTable(levels)) : this.canvas; }
}
