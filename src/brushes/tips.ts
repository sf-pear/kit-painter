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

const rounds = new Map<number, Pic>();
/** A round tip: solid as far out as `hard` (0–1), then fading to nothing at its edge. */
export function roundTip(hard: number): Pic {
  const key = Math.round(Math.min(1, Math.max(0, hard)) * 20), was = rounds.get(key);
  if (was) return was;
  const N = 256, from = Math.min(0.985, key / 20), alpha = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = Math.min(1, Math.max(0, (1 - Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2)) / (1 - from)));
    alpha[y * N + x] = Math.round(255 * f * f * (3 - 2 * f));
  }
  const pic = { w: N, h: N, alpha };
  rounds.set(key, pic);
  return pic;
}
