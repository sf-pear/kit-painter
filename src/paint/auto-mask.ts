/**
 * Rough starting mask generators so artists starting from zero never face a blank mask layer:
 * - `autoEyeOpening`: flood-fills enclosed eye holes from `Lids`, falling back to a soft almond oval if lids are open.
 * - `autoLipMask`: derives a clean starting Lipstick layer from `Lips` by trimming faint outer chin shadow.
 * Pure TypeScript, no React.
 */

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Auto-detects the stereo eye opening mask from a painted `Lids` canvas. */
export function autoEyeOpening(lids: HTMLCanvasElement): HTMLCanvasElement {
  const W = lids.width, H = lids.height, mid = W >> 1;
  const src = lids.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const out = canvasOf(W, H);
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(W, H);
  const dst = img.data;

  // 1. Border flood-fill on low-alpha pixels to find enclosed eye holes
  const free = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) free[i] = src[i * 4 + 3]! < 64 ? 1 : 0;
  const ext = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const push = (idx: number) => {
    if (!free[idx] || ext[idx]) return;
    ext[idx] = 1;
    queue[tail++] = idx;
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % W, y = (idx / W) | 0;
    if (x > 0) push(idx - 1);
    if (x + 1 < W) push(idx + 1);
    if (y > 0) push(idx - W);
    if (y + 1 < H) push(idx + W);
  }

  for (let half = 0; half < 2; half++) {
    const x0 = half === 0 ? 0 : mid, x1 = half === 0 ? mid : W;
    let count = 0;
    for (let y = 0; y < H; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = y * W + x;
        if (free[idx] && !ext[idx]) count++;
      }
    }
    if (count >= 20) {
      for (let y = 0; y < H; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = y * W + x;
          if (free[idx] && !ext[idx]) {
            dst[idx * 4] = dst[idx * 4 + 1] = dst[idx * 4 + 2] = dst[idx * 4 + 3] = 255;
          }
        }
      }
    } else {
      // Open/painterly lid fallback: place a clean almond oval inside the painted lid's bounding box
      let minX = x1, maxX = x0 - 1, minY = H, maxY = -1;
      for (let y = 0; y < H; y++) {
        for (let x = x0; x < x1; x++) {
          if (src[(y * W + x) * 4 + 3]! > 80) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        const cx = (minX + maxX) / 2;
        const cy = minY + (maxY - minY) * 0.56;
        const rx = Math.max(8, (maxX - minX) * 0.34);
        const ry = Math.max(5, (maxY - minY) * 0.24);
        for (let y = Math.max(0, Math.floor(cy - ry - 2)); y <= Math.min(H - 1, Math.ceil(cy + ry + 2)); y++) {
          for (let x = Math.max(x0, Math.floor(cx - rx - 2)); x <= Math.min(x1 - 1, Math.ceil(cx + rx + 2)); x++) {
            const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
            if (d < 1) {
              const a = d > 0.85 ? Math.round(((1 - d) / 0.15) * 255) : 255;
              const p = (y * W + x) * 4;
              dst[p] = dst[p + 1] = dst[p + 2] = 255;
              dst[p + 3] = a;
            }
          }
        }
      }
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Derives a clean starting Lipstick layer from a painted `Lips` canvas by trimming faint outer chin shadow. */
export function autoLipMask(lips: HTMLCanvasElement): HTMLCanvasElement {
  const W = lips.width, H = lips.height;
  const src = lips.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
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
