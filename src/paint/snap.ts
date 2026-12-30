/**
 * Snaps stereo eye accessories (eyelashes, eye makeup) to the upper curve of the active eyelid opening.
 * Pure TypeScript, no React.
 */

function smooth1D(src: Float32Array, x0: number, x1: number, radius: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let x = x0; x < x1; x++) {
    const a = Math.max(x0, x - radius);
    const b = Math.min(x1 - 1, x + radius);
    let sum = 0;
    for (let k = a; k <= b; k++) sum += src[k]!;
    out[x] = sum / (b - a + 1);
  }
  return out;
}

function readPixels(canvas: HTMLCanvasElement, w: number, h: number): Uint8ClampedArray {
  if (canvas.width === w && canvas.height === h) {
    return canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  }
  const tmp = document.createElement("canvas");
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function fillCurve(curve: Float32Array, h0: number, h1: number, minX: number, maxX: number): void {
  const leftVal = curve[minX]!;
  const rightVal = curve[maxX]!;
  for (let x = h0; x < minX; x++) curve[x] = leftVal;
  for (let x = maxX + 1; x < h1; x++) curve[x] = rightVal;
  let last = leftVal;
  for (let x = minX; x <= maxX; x++) {
    if (curve[x]! < 0) curve[x] = last;
    else last = curve[x]!;
  }
}

/**
 * Warps a full-canvas stereo eye layer (`src`) so its lower edge follows the upper contour of `mask`.
 * Left and right halves are processed independently, keeping each outer 20% wing rigid so winged liner/lashes never kink.
 */
export function snapToOpening(src: HTMLCanvasElement, mask: HTMLCanvasElement, out?: HTMLCanvasElement): HTMLCanvasElement {
  const W = src.width;
  const H = src.height;
  const mid = W >> 1;
  const dst = out ?? document.createElement("canvas");
  if (dst.width !== W || dst.height !== H) {
    dst.width = W;
    dst.height = H;
  }
  const ctx = dst.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  if (W < 2 || H < 1) return dst;

  const srcData = readPixels(src, W, H);
  const maskData = readPixels(mask, W, H);
  const yOffset = 0;
  const step = 1;

  for (let half = 0; half < 2; half++) {
    const isLeft = half === 0;
    const h0 = isLeft ? 0 : mid;
    const h1 = isLeft ? mid : W;
    if (h1 <= h0) continue;

    // 1. Extract yTop[x] from mask (first y where mask alpha > 128)
    const rawTop = new Float32Array(W).fill(-1);
    let xMin = h1;
    let xMax = h0 - 1;
    for (let x = h0; x < h1; x++) {
      for (let y = 0; y < H; y++) {
        if (maskData[(y * W + x) * 4 + 3]! > 128) {
          rawTop[x] = y;
          if (x < xMin) xMin = x;
          if (x > xMax) xMax = x;
          break;
        }
      }
    }
    if (xMin > xMax) {
      ctx.drawImage(src, h0, 0, h1 - h0, H, h0, 0, h1 - h0, H);
      continue;
    }
    fillCurve(rawTop, h0, h1, xMin, xMax);
    const topRadius = Math.max(1, Math.round((xMax - xMin) * 0.035));
    const yTop = smooth1D(rawTop, h0, h1, topRadius);

    // 2. Extract yBot[x] from src (last y where solid lash root alpha > 110, falling back to > 35)
    const rawBot = new Float32Array(W).fill(-1);
    let sMin = h1;
    let sMax = h0 - 1;
    for (let x = h0; x < h1; x++) {
      let fallback = -1;
      for (let y = H - 1; y >= 0; y--) {
        const a = srcData[(y * W + x) * 4 + 3]!;
        if (a > 110) {
          rawBot[x] = y;
          if (x < sMin) sMin = x;
          if (x > sMax) sMax = x;
          break;
        }
        if (fallback < 0 && a > 35) fallback = y;
      }
      if (rawBot[x]! < 0 && fallback >= 0) {
        rawBot[x] = fallback;
        if (x < sMin) sMin = x;
        if (x > sMax) sMax = x;
      }
    }
    if (sMin > sMax) continue;
    fillCurve(rawBot, h0, h1, sMin, sMax);
    const botRadius = Math.max(1, Math.round((sMax - sMin) * 0.06));
    const yBot = smooth1D(rawBot, h0, h1, botRadius);

    // 3. Keep outer 20% wing rigid and draw vertical slices
    if (isLeft) {
      const xRootStart = Math.round(sMin + (sMax - sMin) * 0.2);
      const rootY = yBot[xRootStart]!;
      for (let x = h0; x < xRootStart; x++) yBot[x] = rootY;
      const scaleX = Math.min(2.2, Math.max(0.5, (xMax - xMin) / Math.max(1, sMax - xRootStart)));
      for (let sx = sMin; sx <= sMax; sx += step) {
        const sw = Math.min(step, h1 - sx);
        const dx = xMin + (sx - xRootStart) * scaleX;
        const wingLift = dx < xMin ? (xMin - dx) * 0.22 : 0;
        const clampedDx = Math.max(0, Math.min(mid - 1, Math.round(dx)));
        const dy = yTop[clampedDx]! - wingLift - yBot[sx]! + yOffset;
        ctx.drawImage(src, sx, 0, sw, H, dx, dy, sw * scaleX + 0.5, H);
      }
    } else {
      const xRootEnd = Math.round(sMax - (sMax - sMin) * 0.2);
      const rootY = yBot[xRootEnd]!;
      for (let x = xRootEnd + 1; x < h1; x++) yBot[x] = rootY;
      const scaleX = Math.min(2.2, Math.max(0.5, (xMax - xMin) / Math.max(1, xRootEnd - sMin)));
      for (let sx = sMin; sx <= sMax; sx += step) {
        const sw = Math.min(step, h1 - sx);
        const dx = xMin + (sx - sMin) * scaleX;
        const wingLift = dx > xMax ? (dx - xMax) * 0.22 : 0;
        const clampedDx = Math.max(mid, Math.min(W - 1, Math.round(dx)));
        const dy = yTop[clampedDx]! - wingLift - yBot[sx]! + yOffset;
        ctx.drawImage(src, sx, 0, sw, H, dx, dy, sw * scaleX + 0.5, H);
      }
    }
  }

  return dst;
}

/** CPU baking helper: snaps `src` ImageData to `mask` ImageData. */
export function snapImageData(src: ImageData, mask: ImageData): ImageData {
  const toCanvas = (data: ImageData) => {
    const c = document.createElement("canvas");
    c.width = data.width;
    c.height = data.height;
    c.getContext("2d")!.putImageData(data, 0, 0);
    return c;
  };
  const snapped = snapToOpening(toCanvas(src), toCanvas(mask));
  return snapped.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, src.width, src.height);
}

/** Caches snapped canvases keyed by `srcId|maskId`. */
export class SnapCache {
  private cache = new Map<string, HTMLCanvasElement>();

  get(srcId: string, maskId: string, src: HTMLCanvasElement, mask: HTMLCanvasElement): HTMLCanvasElement {
    const key = `${srcId}|${maskId}`;
    let hit = this.cache.get(key);
    if (!hit) {
      hit = snapToOpening(src, mask);
      this.cache.set(key, hit);
    }
    return hit;
  }

  invalidate(id: string): void {
    for (const key of [...this.cache.keys()]) {
      const sep = key.indexOf("|");
      if (key.slice(0, sep) === id || key.slice(sep + 1) === id) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }
}
