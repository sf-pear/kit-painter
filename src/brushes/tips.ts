/** Pictures from files made into what a brush stamps. No screens in here. */
import { halved, type Curve, type Pic, type StampBrush } from "../paint/stamps";
import type { Picture } from "./png";

/** The biggest side a tip is kept at: Size ends at 300. */
const MOST = 512;
/** No bigger than a brush can paint. */
export function fitted(pic: Pic): Pic {
  let p = pic;
  while (Math.max(p.w, p.h) > MOST) p = halved(p);
  return p;
}
/** A picture as how solid it is: dark paints and light doesn't, and what is see-through never does. One that is all light on nothing (a white tip) goes by what is see-through alone. */
export function solidOf({ w, h, rgba }: Picture): Pic {
  const alpha = new Uint8Array(w * h), whole = new Uint8Array(w * h);
  let dark = 0, solid = 0, clear = false;
  for (let i = 0, o = 0; i < alpha.length; i++, o += 4) {
    const light = 0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!, a = rgba[o + 3]!;
    alpha[i] = Math.round((a * (255 - light)) / 255);
    whole[i] = a;
    dark = Math.max(dark, alpha[i]!); solid = Math.max(solid, a);
    if (a < 128) clear = true;
  }
  return { w, h, alpha: clear && dark < solid * 0.4 ? whole : alpha };
}
/** Without the empty edges. Nothing at all in it: `undefined`. */
export function trimmed({ w, h, alpha }: Pic): Pic | undefined {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x]! > 4) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
  if (x1 < 0) return undefined;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) out.set(alpha.subarray((y + y0) * w + x0, (y + y0) * w + x0 + W), y * W);
  return { w: W, h: H, alpha: out };
}

/** From `least` at nothing to all of it at full. */
export const upFrom = (least: number): Curve => [[0, least], [1, 1]];
/** What a picture opened on its own paints like: a plain stamp, close enough to make a line, bigger the harder it is pressed. */
export const PLAIN_STAMP: StampBrush = { spacing: 0.05, angle: 0, flow: 1, opacity: 1, sizeBy: [{ by: "pressure", curve: upFrom(0.15) }] };

/** A paper, `brighter` (in 0–255) and with its light and dark `stronger` times as far apart. `turned`: light holds the paint off in place of dark. */
export function paperFor({ w, h, alpha }: Pic, brighter: number, stronger: number, turned: boolean): Pic {
  return { w, h, alpha: alpha.map((v) => { const x = Math.min(255, Math.max(0, (v - 128) * stronger + 128 + brighter)); return turned ? 255 - x : x; }) };
}

const smooth = (f: number) => f * f * (3 - 2 * f);
const made = new Map<string, Pic>();
/** A tip worked out and not painted. `hard`: solid as far out as this, 0–1, across and up and down, then `fade` to nothing at its edge: 1 is all of it, 0 none. */
export function madeTip(across: number, down: number, square: boolean, fade: (left: number) => number = smooth, key = ""): Pic {
  const step = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 20) / 20, x0 = step(across), y0 = step(down), name = `${x0} ${y0} ${square} ${key}`, was = made.get(name);
  if (was) return was;
  // Never quite sharp, so an edge isn't jagged.
  const N = 256, a = Math.min(0.985, x0), b = Math.min(0.985, y0), alpha = new Uint8Array(N * N), left = (r: number, from: number) => Math.min(1, Math.max(0, (1 - r) / (1 - from)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = Math.abs(x + 0.5 - N / 2) / (N / 2), v = Math.abs(y + 0.5 - N / 2) / (N / 2), r = Math.hypot(u, v);
    // Round, how far it is solid goes from the one to the other with the way out.
    const on = square ? fade(left(u, a)) * fade(left(v, b)) : r ? fade(left(r, (a * u * u + b * v * v) / (r * r))) : fade(1);
    alpha[y * N + x] = Math.round(255 * Math.min(1, Math.max(0, on)));
  }
  const pic = { w: N, h: N, alpha };
  if (made.size > 100) made.clear();
  made.set(name, pic);
  return pic;
}
export const roundTip = (hard: number) => madeTip(hard, hard, false);
/** The tip `size` pixels big with only some of its pixels, `density` of them, each as much weaker as `uneven` lets chance make it. */
export function speckled(tip: Pic, size: number, density: number, uneven: number, random: () => number = Math.random): Pic {
  const n = Math.max(1, Math.min(MOST, Math.round(size))), alpha = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (random() < density) alpha[y * n + x] = tip.alpha[Math.floor(((y + 0.5) * tip.h) / n) * tip.w + Math.floor(((x + 0.5) * tip.w) / n)]! * (1 - uneven * random());
  return { w: n, h: n, alpha };
}
