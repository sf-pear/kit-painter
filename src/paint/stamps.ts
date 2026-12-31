/**
 * A brush that stamps a picture along the stroke. One layer in, the same out, as the MyPaint engine (`mypaint.ts`), so
 * Mirror, undo and layers that keep their colours work the same for both. No screens in here, nothing that needs a browser.
 *
 * It is here and not in `engine/`: MyPaint's engine only makes round and oval dabs, worked out from sums, and a stamp
 * shares nothing with it but where the pen went. It is also fast enough here, and testable without building the engine.
 */
import type { Changed, Painter, Spot, StrokeSettings } from "./mypaint";

/** How solid a picture is, 0–255 for each pixel, row by row. */
export type Pic = { w: number; h: number; alpha: Uint8Array };
export type Curve = readonly (readonly [number, number])[];
/** What a setting answers to. `tilt`: 0 upright, 1 flat. `stroke`: by chance, the same for a whole stroke. `fade`: from 0 to 1 over the first `over` stamps. */
export type By = { by: "pressure" | "tilt" | "speed" | "random" | "stroke" | "fade"; /** What it is multiplied by, for 0 to 1. Absent: the same as goes in. */ curve?: Curve; over?: number };
/** What turns a stamp: the way the stroke goes, the way it went at first, the way the pen leans, or chance. `much`: for chance, how far each way, in turns. */
export type Turn = { by: "path" | "start" | "lean" | "random" | "stroke"; much?: number };
export type StampBrush = {
  /** Which of its pictures, when it has several: by chance, or each in turn. */
  pick?: "random" | "turns";
  /** From one stamp to the next, for a stamp 1 long. */
  spacing: number;
  /** Degrees, to the left. */
  angle: number;
  turn?: Turn[];
  /** How high it is against its own height. */
  ratio?: number;
  flipX?: boolean; flipY?: boolean;
  /** Upside down or mirrored by chance. */
  flips?: { x?: boolean; y?: boolean };
  /** How far a stamp may land beside the stroke, for a stamp 1 long; `along`: also before and after its place. */
  scatter?: number;
  along?: boolean;
  /** Stamps at each place. */
  count?: number;
  /** How much one stamp lays down, 0–1. */
  flow: number;
  /** The most a stroke can lay down, 0–1, however often it crosses itself. `builds`: it has no such end. */
  opacity: number;
  builds?: boolean;
  /** The settings that answer to the pen. Several for one are multiplied. */
  sizeBy?: By[]; opacityBy?: By[]; flowBy?: By[]; ratioBy?: By[]; scatterBy?: By[];
  /** The paper's grain: how wide one tile of it is in picture pixels, and how much of it shows, 0–1. `cuts`: it is taken away from the paint, so a light press only reaches where the paper takes most. */
  paper?: { across: number; depth: number; cuts?: boolean };
};
export type Pics = { tips: Pic[]; paper?: Pic };

/** A picture at half size, again and again, each with an empty edge all round so it can be read a little past its own. */
type Level = { w: number; h: number; wide: number; a: Uint8Array };
const padded = ({ w, h, alpha }: Pic): Level => {
  const wide = w + 2, a = new Uint8Array(wide * (h + 2));
  for (let y = 0; y < h; y++) a.set(alpha.subarray(y * w, (y + 1) * w), (y + 1) * wide + 1);
  return { w, h, wide, a };
};
export function halved({ w, h, alpha }: Pic): Pic {
  const W = Math.max(1, Math.ceil(w / 2)), H = Math.max(1, Math.ceil(h / 2)), out = new Uint8Array(W * H);
  const at = (x: number, y: number) => (x < w && y < h ? alpha[y * w + x]! : 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1) + 2) >> 2;
  return { w: W, h: H, alpha: out };
}
type Tip = { long: number; w: number; h: number; levels: Level[] };
function tipOf(pic: Pic): Tip {
  const levels = [padded(pic)];
  for (let p = pic; p.w > 1 || p.h > 1;) { p = halved(p); levels.push(padded(p)); }
  return { long: Math.max(pic.w, pic.h), w: pic.w, h: pic.h, levels };
}

/** A curve's height: straight between its points, flat past the ends. */
export function curveAt(points: Curve, x: number): number {
  let [x0, y0] = points[0] ?? [0, 1];
  if (x <= x0) return y0;
  for (const [x1, y1] of points) {
    if (x <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    x0 = x1; y0 = y1;
  }
  return y0;
}
const RAD = Math.PI / 180;
/** The speed that counts as fast, in picture pixels each millisecond. */
const FAST = 3;
/** No two stamps are closer than this part of their size, or this many pixels: many brushes ask for more than can be seen. What is left out is laid down by the others. */
const CLOSEST = 0.025, CLOSEST_PX = 0.6;

/** How big a stamp is at a pressure, for one 1 long at full: the circle round the pointer. */
export const sizeAt = (brush: StampBrush, pressure: number) => (brush.sizeBy ?? []).reduce((v, b) => (b.by === "pressure" ? v * (b.curve ? curveAt(b.curve, pressure) : pressure) : v), 1);

export class Stamps implements Painter {
  private brush: StampBrush = { spacing: 1, angle: 0, flow: 1, opacity: 1 };
  private tips: Tip[] = [];
  private pics: Pics | undefined;
  private paper: Pic | undefined;
  private w = 0;
  private h = 0;
  private under = new Uint8ClampedArray(0);
  private out = new Uint8ClampedArray(0);
  /** How much of the stroke lies on each pixel, 0–1. */
  private laid = new Float32Array(0);
  private box: [number, number, number, number] | undefined;
  private s: StrokeSettings = { size: 1, strength: 1, shade: 0 };
  private at: Spot = { x: 0, y: 0, pressure: 1, time: 0 };
  /** How far it still is to the next stamp. */
  private left = 0;
  private made = 0;
  private speed = 0;
  /** Which way the stroke goes, and went at first, in degrees to the left. */
  private way: number | undefined;
  private first: number | undefined;
  private chance = 0;

  /** `random`: 0 to 1, chance itself unless a test wants it the same each time. */
  constructor(random: () => number = Math.random) { this.random = random; }
  private random: () => number;

  /** The brush the next strokes are painted with. */
  use(brush: StampBrush, pics: Pics) {
    this.brush = brush;
    if (pics === this.pics) return;
    this.pics = pics;
    this.tips = pics.tips.map(tipOf);
    this.paper = pics.paper;
  }

  begin(layer: Uint8ClampedArray, w: number, h: number, _text: string, s: StrokeSettings, at: Spot) {
    if (w * h !== this.laid.length) { this.laid = new Float32Array(w * h); this.under = new Uint8ClampedArray(w * h * 4); this.out = new Uint8ClampedArray(w * h * 4); }
    else this.laid.fill(0);
    this.w = w; this.h = h;
    this.under.set(layer);
    this.out.set(layer);
    this.box = undefined;
    this.s = s;
    this.at = at;
    this.left = this.made = this.speed = 0;
    this.way = this.first = undefined;
    this.chance = this.random();
    // One that follows the stroke waits to know which way it goes.
    if (!this.brush.turn?.some((t) => t.by === "path" || t.by === "start")) this.left = this.place(at);
  }

  move(to: Spot) {
    const from = this.at, dx = to.x - from.x, dy = to.y - from.y, far = Math.hypot(dx, dy);
    if (!(far > 0)) { this.at = { ...to, x: from.x, y: from.y }; return; }
    this.way = Math.atan2(-dy, dx) / RAD;
    this.first ??= this.way;
    const now = Math.min(1, far / Math.max(1, to.time - from.time) / FAST);
    this.speed += (now - this.speed) * 0.4;
    const mix = (a: number, b: number, f: number) => a + (b - a) * f;
    let gone = this.left;
    while (gone <= far) {
      const f = gone / far;
      gone += this.place({
        x: from.x + dx * f, y: from.y + dy * f, pressure: mix(from.pressure, to.pressure, f), time: mix(from.time, to.time, f),
        tiltX: mix(from.tiltX ?? 0, to.tiltX ?? 0, f), tiltY: mix(from.tiltY ?? 0, to.tiltY ?? 0, f),
      });
    }
    this.left = gone - far;
    this.at = to;
  }

  end() { if (!this.made) this.place(this.at); }

  private by(all: readonly By[] | undefined, at: Spot): number {
    let v = 1;
    for (const { by, curve, over } of all ?? []) {
      const x = by === "pressure" ? at.pressure : by === "tilt" ? Math.min(1, Math.hypot(at.tiltX ?? 0, at.tiltY ?? 0)) : by === "speed" ? this.speed
        : by === "random" ? this.random() : by === "stroke" ? this.chance : Math.min(1, this.made / Math.max(1, over ?? 25));
      v *= curve ? curveAt(curve, x) : x;
    }
    return v;
  }

  /** Stamps at a place on the stroke. Returns how far on the next place is. */
  private place(at: Spot): number {
    const b = this.brush, size = Math.max(1, this.s.size * this.by(b.sizeBy, at));
    const asked = Math.max(0.01, b.spacing * size), step = Math.max(asked, size * CLOSEST, CLOSEST_PX), lean = Math.atan2(-(at.tiltY ?? 0), at.tiltX ?? 0) / RAD;
    const count = Math.max(1, Math.round(b.count ?? 1)), opacity = Math.min(1, b.opacity * this.by(b.opacityBy, at));
    for (let i = 0; i < count; i++) {
      let turn = b.angle;
      for (const t of b.turn ?? []) turn += t.by === "path" ? this.way ?? 0 : t.by === "start" ? this.first ?? 0 : t.by === "lean" ? lean : ((t.by === "random" ? this.random() : this.chance) * 2 - 1) * (t.much ?? 0.5) * 360;
      let { x, y } = at;
      const far = (b.scatter ?? 0) * this.by(b.scatterBy, at) * size;
      if (far) {
        const beside = (this.random() * 2 - 1) * far, along = b.along ? (this.random() * 2 - 1) * far : 0, way = (this.way ?? 0) * RAD, c = Math.cos(way), s = Math.sin(way);
        x += along * c + beside * s; y += beside * c - along * s;
      }
      const pressed = this.by(b.flowBy, at);
      let flow = Math.min(1, b.flow * pressed) * (b.builds ? opacity : 1);
      if (step > asked && flow < 1) flow = 1 - (1 - flow) ** (step / asked);
      const n = this.tips.length, tip = this.tips[n < 2 ? 0 : b.pick === "turns" ? this.made % n : Math.min(n - 1, Math.floor(this.random() * n))];
      const dab = { size, turn, ratio: Math.max(0.02, (b.ratio ?? 1) * this.by(b.ratioBy, at)), flow, cut: pressed > 0 ? flow / pressed : 0, most: b.builds ? 1 : opacity, flipX: !!b.flipX !== (!!b.flips?.x && this.random() < 0.5), flipY: !!b.flipY !== (!!b.flips?.y && this.random() < 0.5) };
      this.made++;
      if (!tip || !(flow > 0) || !(opacity > 0)) continue;
      this.stamp(tip, x, y, dab, false);
      if (this.s.mirror !== undefined) this.stamp(tip, 2 * this.s.mirror - x, y, dab, true);
    }
    return step;
  }

  private stamp(tip: Tip, x: number, y: number, d: { size: number; turn: number; ratio: number; flow: number; /** What the paper takes away: against how hard the pen is pressed, not how faint the brush is. */ cut: number; most: number; flipX: boolean; flipY: boolean }, mirrored: boolean) {
    const { w, h, laid, paper } = this, k = d.size / tip.long, halfW = (tip.w * k) / 2, halfH = (tip.h * k * d.ratio) / 2;
    const c = Math.cos(d.turn * RAD), s = Math.sin(d.turn * RAD), outX = Math.abs(c) * halfW + Math.abs(s) * halfH + 1, outY = Math.abs(s) * halfW + Math.abs(c) * halfH + 1;
    const x0 = Math.max(0, Math.floor(x - outX)), x1 = Math.min(w, Math.ceil(x + outX) + 1), y0 = Math.max(0, Math.floor(y - outY)), y1 = Math.min(h, Math.ceil(y + outY) + 1);
    if (x0 >= x1 || y0 >= y1) return;
    // The smallest of its sizes that is still as big as the stamp.
    let n = 0;
    while (n + 1 < tip.levels.length && tip.levels[n + 1]!.w >= tip.w * k && tip.levels[n + 1]!.h >= tip.h * k) n++;
    const { w: lw, h: lh, wide, a } = tip.levels[n]!, perX = (lw / (2 * halfW)) * (d.flipX ? -1 : 1), perY = (lh / (2 * halfH)) * (d.flipY ? -1 : 1), side = mirrored ? -1 : 1;
    // One pixel to the right on the layer is this far on the picture.
    const du = c * perX * side, dv = s * perY * side, flow = d.flow / 255, { most } = d;
    const grain = paper && this.brush.paper, per = grain ? paper.w / Math.max(1, grain.across) : 0, depth = grain ? grain.depth : 0, cuts = grain?.cuts ? grain.depth * d.cut : 0;
    for (let py = y0; py < y1; py++) {
      const oy = py + 0.5 - y, ox = x0 + 0.5 - x;
      let u = ox * du - oy * s * perX + lw / 2 + 0.5, v = ox * dv + oy * c * perY + lh / 2 + 0.5;
      const row = grain ? (Math.floor(py * per) % paper!.h) * paper!.w : 0;
      for (let i = py * w + x0, px = x0; px < x1; i++, px++, u += du, v += dv) {
        if (u < 0 || v < 0 || u >= lw + 1 || v >= lh + 1) continue;
        const ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi, at = vi * wide + ui, top = a[at]! + (a[at + 1]! - a[at]!) * fu, low = a[at + wide]! + (a[at + wide + 1]! - a[at + wide]!) * fu;
        let on = (top + (low - top) * fv) * flow;
        if (on <= 0) continue;
        if (grain) {
          const takes = paper!.alpha[row + (Math.floor(px * per) % paper!.w)]! / 255;
          if (cuts) on -= cuts * (1 - takes); else on *= 1 - depth + depth * takes;
          if (on <= 0) continue;
        }
        const was = laid[i]!;
        if (was < most) laid[i] = was + (most - was) * on;
      }
    }
    const b = this.box;
    this.box = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1];
  }

  changed(): Changed | undefined {
    if (!this.box) return undefined;
    const [x0, y0, x1, y1] = this.box, { under: u, out: o, laid, w, s: { strength, shade } } = this;
    this.box = undefined;
    for (let y = y0; y < y1; y++) for (let p = y * w + x0, end = y * w + x1; p < end; p++) {
      const a = laid[p]! * strength;
      // What the stroke doesn't reach keeps its exact bytes.
      if (a < 0.001) continue;
      const i = p * 4, ua = (u[i + 3]! / 255) * (1 - a), all = a + ua;
      o[i] = o[i + 1] = o[i + 2] = (shade * a + u[i]! * ua) / all;
      o[i + 3] = all * 255;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  pixels(): Uint8ClampedArray<ArrayBuffer> { return this.out; }
}
