/**
 * Levels: which greys of a drawing count as black, as white and as the middle, as in any image editor. Kept beside
 * the drawing and put on when it is shown or exported; the drawing's own pixels never change.
 * No screens or React in here.
 */
export type Levels = {
  /** The grey (0–255) shown as black. */
  black: number;
  /** The grey shown as white. Over 255 the lightest grey there is stays short of white: how a flat white drawing is brought down to a base colour. */
  white: number;
  /** Over 1 lightens the middle greys, under 1 darkens them. */
  gamma: number;
};
export const NO_LEVELS: Levels = { black: 0, white: 255, gamma: 1 };
export const MAX_BLACK = 254, MAX_WHITE = 510, MIN_GAMMA = 0.1, MAX_GAMMA = 10;
const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const isPlain = (l: Levels | undefined) => !l || (l.black === 0 && l.white === 255 && l.gamma === 1);

/** Saved levels made whole, or nothing where they change nothing or can't be read. */
export function readLevels(v: unknown): Levels | undefined {
  if (!v || typeof v !== "object") return undefined;
  const n = v as Record<string, unknown>, get = (k: keyof Levels, min: number, max: number) => (typeof n[k] === "number" && Number.isFinite(n[k]) ? within(n[k] as number, min, max) : NO_LEVELS[k]);
  const black = get("black", 0, MAX_BLACK);
  const l = { black, white: Math.max(black + 1, get("white", 1, MAX_WHITE)), gamma: get("gamma", MIN_GAMMA, MAX_GAMMA) };
  return isPlain(l) ? undefined : l;
}

// bounded: one per levels object, gone with it (a change makes a new one)
const tables = new WeakMap<Levels, Uint8Array>();
/** What each grey becomes. */
export function levelsTable(l: Levels): Uint8Array {
  let t = tables.get(l);
  if (!t) tables.set(l, (t = Uint8Array.from({ length: 256 }, (_, g) => Math.round(255 * within((g - l.black) / (l.white - l.black), 0, 1) ** (1 / l.gamma)))));
  return t;
}
/** The grey to paint with so that it is shown as `shown`, or as near as the levels allow. */
export function unlevelled(l: Levels | undefined, shown: number): number {
  if (!l || isPlain(l)) return shown;
  const t = levelsTable(l);
  let best = 0;
  for (let g = 1; g < 256; g++) {
    const d = Math.abs(t[g]! - shown), was = Math.abs(t[best]! - shown);
    // Of the greys that are all shown the same, the one nearest the greys still told apart.
    if (d < was || (d === was && shown < 128)) best = g;
  }
  return best;
}

const ramps = new WeakMap<Uint8Array, WeakMap<Levels, Uint8Array>>();
/** A ramp as seen by a drawing with these levels: grey in, levels, then colour, in one look-up. */
export function levelledRamp(ramp: Uint8Array, l: Levels | undefined): Uint8Array {
  if (!l || isPlain(l)) return ramp;
  let known = ramps.get(ramp);
  if (!known) ramps.set(ramp, (known = new WeakMap()));
  let out = known.get(l);
  if (!out) {
    const t = levelsTable(l);
    out = new Uint8Array(256 * 4);
    for (let g = 0; g < 256; g++) out.set(ramp.subarray(t[g]! * 4, t[g]! * 4 + 4), g * 4);
    known.set(l, out);
  }
  return out;
}

/** How much of a drawing each grey covers, see-through pixels counting for less. */
export function greysOf(data: ImageData): Float64Array {
  const out = new Float64Array(256), d = data.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]! >= 8) out[d[i]!]! += d[i + 3]! / 255;
  return out;
}
/** The most common grey (its near neighbours counted with it), or nothing for an empty drawing. */
export function commonGrey(greys: Float64Array): number | undefined {
  let best = -1, most = 0;
  for (let g = 0; g < 256; g++) {
    let sum = greys[g]! * 1.01;
    for (const n of [1, 2]) sum += (greys[g - n] ?? 0) + (greys[g + n] ?? 0);
    if (sum > most && greys[g]! > 0) { most = sum; best = g; }
  }
  return best < 0 ? undefined : best;
}
/**
 * Levels that show the drawing's most common grey as the material's base (0–1). Gamma does it where a gentle one is
 * enough; a drawing close to all white or all black also needs its white point moved. Pure black can't be lifted.
 */
export function fitLevels(greys: Float64Array, base: number, from: Levels = NO_LEVELS): Levels | undefined {
  const common = commonGrey(greys);
  if (common === undefined) return undefined;
  const to = within(base, 0.02, 0.98);
  // Keeps the black and white points set by hand unless the common grey is outside them.
  const { black, white } = common > from.black && common < from.white ? from : NO_LEVELS;
  if (common <= black) return undefined;
  const gammaFor = (w: number) => Math.log(Math.min(0.9999, (common - black) / (w - black))) / Math.log(to);
  let w = white, gamma = gammaFor(w);
  if (gamma < 0.4 || gamma > 2.5) {
    w = within(Math.round(black + (common - black) / to ** (gamma < 0.4 ? 1 : 2.5)), common + 1, MAX_WHITE);
    gamma = gammaFor(w);
  }
  return { black, white: w, gamma: within(gamma, MIN_GAMMA, MAX_GAMMA) };
}
