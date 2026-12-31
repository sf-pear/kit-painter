/**
 * Carries what was painted along one eye opening (lashes) to another: from the eye shape it was drawn on to the one
 * worn. Only the two openings say where everything goes, never the picture itself, so a lash stays put whatever is
 * drawn beside it. Plain sums, no canvas: the graphics card (`tone-map.ts`) and the exports (`bake.ts`) both use them.
 */
export type Pixels = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray };
/** The top edge of an opening in one half of the face: its first and last column, and the row the opening starts at in each column between. */
export type Edge = { from: number; to: number; top: Float32Array };
/** An opening's top edge, left and right of the middle column; nothing where that half has no opening. */
export type Edges = readonly [Edge | undefined, Edge | undefined];
/** For each column shown: how far to the side its paint comes from, and how far down that paint is moved. In pixels. */
export type Carry = { across: Float32Array; down: Float32Array };

/** An opening counts as open where it is at least half solid. */
const SOLID = 128;
/** How far a painted edge is evened out, as a part of the opening's width: enough to lose the brush's steps, not the curve. */
const EVEN = 0.035;

function edgeOf({ width: w, height: h, data }: Pixels, x0: number, x1: number): Edge | undefined {
  const raw = new Float32Array(w).fill(-1);
  let from = -1, to = -1;
  for (let x = x0; x < x1; x++) {
    let y = 0;
    while (y < h && data[(y * w + x) * 4 + 3]! < SOLID) y++;
    if (y === h) continue;
    raw[x] = y;
    if (from < 0) from = x;
    to = x;
  }
  if (from < 0) return undefined;
  // A column with no opening between two that have one: straight from the one to the other.
  for (let x = from + 1, last = from; x <= to; x++) {
    if (raw[x]! < 0) continue;
    for (let k = last + 1; k < x; k++) raw[k] = raw[last]! + ((raw[x]! - raw[last]!) * (k - last)) / (x - last);
    last = x;
  }
  const top = new Float32Array(to - from + 1), reach = Math.round((to - from) * EVEN);
  for (let x = from; x <= to; x++) {
    // As far to one side as to the other, so the corners stay where they are.
    const r = Math.min(reach, x - from, to - x);
    let sum = 0;
    for (let k = x - r; k <= x + r; k++) sum += raw[k]!;
    top[x - from] = sum / (2 * r + 1);
  }
  return { from, to, top };
}
export function edgesOf(opening: Pixels): Edges {
  const mid = opening.width >> 1;
  return [edgeOf(opening, 0, mid), edgeOf(opening, mid, opening.width)];
}

const rowAt = (e: Edge, x: number) => {
  const at = Math.min(e.to - e.from, Math.max(0, x - e.from)), i = Math.floor(at), a = e.top[i]!;
  return a + ((e.top[i + 1] ?? a) - a) * (at - i);
};

/**
 * From the opening a picture was drawn on to the one worn. Between the corners its columns are spread evenly over the
 * worn opening; outside them it moves with the nearest corner and keeps its shape, so a wing never bends. A half
 * where either has no opening stays as painted; nothing at all where neither half moves.
 */
export function carryOf(drawn: Edges, worn: Edges, width: number): Carry | undefined {
  const across = new Float32Array(width), down = new Float32Array(width), mid = width >> 1;
  for (const half of [0, 1] as const) {
    const a = drawn[half], b = worn[half];
    if (!a || !b) continue;
    const spread = (a.to - a.from) / Math.max(1, b.to - b.from);
    for (let x = half ? mid : 0; x < (half ? width : mid); x++) {
      const s = x < b.from ? x - b.from + a.from : x > b.to ? x - b.to + a.to : a.from + (x - b.from) * spread;
      across[x] = s - x;
      down[x] = rowAt(b, x) - rowAt(a, s);
    }
  }
  return across.some((v) => v !== 0) || down.some((v) => v !== 0) ? { across, down } : undefined;
}

/** Where on the picture as painted a place on the picture as shown is: so a pen draws under its own tip. */
export function carriedFrom({ across, down }: Carry, x: number, y: number): readonly [number, number] {
  const at = Math.min(across.length - 1, Math.max(0, x)), i = Math.floor(at), k = at - i, j = Math.min(across.length - 1, i + 1);
  return [x + across[i]! + (across[j]! - across[i]!) * k, y - (down[i]! + (down[j]! - down[i]!) * k)];
}

/** A picture carried: what the graphics card shows, for files. Paint never crosses the middle of the face. */
export function carried(src: Pixels, { across, down }: Carry): Uint8ClampedArray<ArrayBuffer> {
  const { width: w, height: h, data: s } = src, out = new Uint8ClampedArray(w * h * 4), mid = w >> 1;
  for (let x = 0; x < w; x++) {
    const sx = x + across[x]!, left = Math.floor(sx), fx = sx - left;
    const lo = x < mid ? 0 : mid, hi = x < mid ? mid : w;
    for (let y = 0; y < h; y++) {
      const sy = y - down[x]!, up = Math.floor(sy), fy = sy - up;
      let r = 0, g = 0, b = 0, a = 0;
      for (let n = 0; n < 4; n++) {
        const px = left + (n & 1), py = up + (n >> 1);
        if (px < lo || px >= hi || py < 0 || py >= h) continue;
        const i = (py * w + px) * 4, k = s[i + 3]! * (n & 1 ? fx : 1 - fx) * (n >> 1 ? fy : 1 - fy);
        r += s[i]! * k; g += s[i + 1]! * k; b += s[i + 2]! * k; a += k;
      }
      if (a <= 0) continue;
      const i = (y * w + x) * 4;
      out[i] = r / a; out[i + 1] = g / a; out[i + 2] = b / a; out[i + 3] = a;
    }
  }
  return out;
}
