/**
 * Rough starting mask generators so artists starting from zero never face a blank mask layer:
 * - `maskFrom`: a mask from another layer of its feature: the holes in it, or else its shape.
 * - `trimmed`: a layer to start from another of its feature (lipstick from lips), without its faint edges.
 * Pure TypeScript, no React.
 */

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** A mask to start from another layer of its feature: the holes painted round (eyes in lids), or else its whole shape. */
export function maskFrom(from: HTMLCanvasElement): HTMLCanvasElement {
  const W = from.width, H = from.height;
  const src = from.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const out = canvasOf(W, H), octx = out.getContext("2d")!, img = octx.createImageData(W, H), dst = img.data;
  const free = (i: number) => src[i * 4 + 3]! < 64;
  // What can be reached from the edge without crossing paint is outside; what is left is a hole.
  const outside = new Uint8Array(W * H), queue = new Int32Array(W * H);
  let head = 0, tail = 0, holes = 0, paint = 0;
  const push = (i: number) => { if (free(i) && !outside[i]) { outside[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (head < tail) {
    const i = queue[head++]!, x = i % W;
    if (x > 0) push(i - 1);
    if (x + 1 < W) push(i + 1);
    if (i >= W) push(i - W);
    if (i + W < W * H) push(i + W);
  }
  for (let i = 0; i < W * H; i++) if (!free(i)) paint++; else if (!outside[i]) holes++;
  // A gap left by the brush is no hole worth a mask.
  const round = holes > paint / 10;
  for (let i = 0; i < W * H; i++) dst.fill(round ? (free(i) && !outside[i] ? 255 : 0) : src[i * 4 + 3]!, i * 4, i * 4 + 4);
  octx.putImageData(img, 0, 0);
  return out;
}

/** Derives a clean starting Lipstick layer from a painted `Lips` canvas by trimming faint outer chin shadow. */
export function trimmed(from: HTMLCanvasElement): HTMLCanvasElement {
  const W = from.width, H = from.height;
  const src = from.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const out = canvasOf(W, H);
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(W, H);
  const dst = img.data;
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]!;
    if (a < 48) continue;
    const kept = a >= 120 ? a : Math.round(((a - 48) / 72) * a);
    dst[i] = src[i]!;
    dst[i + 1] = src[i + 1]!;
    dst[i + 2] = src[i + 2]!;
    dst[i + 3] = kept;
  }
  octx.putImageData(img, 0, 0);
  return out;
}
