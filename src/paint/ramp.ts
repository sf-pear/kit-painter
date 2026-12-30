/**
 * Colour ramps: a layer is kept as grey (dark = shadow, light = highlight) and shown through a ramp worked out from
 * ONE picked colour, so any skin, hair or eye colour gets painted-looking shadows and highlights instead of a flat
 * tint. What a layer's grey means is its **material**, and a material is data, kept in the kit: which colour it
 * takes, and steps along the grey scale, each that colour shifted in OKLab or a fixed colour. DEFAULT_MATERIALS is
 * what a kit starts with; nothing in here knows one material from another.
 * No screens or React in here: Pixel Forge can take this file as it is.
 */
import { isBlend, type Blend } from "./blend";

export type Tone = { id: string; name: string; colour: string };
/** The colours a character is shown in. */
export type Colours = { skin: string; hair: string; eyes: string; /** The eyebrows' own colour; absent: the hair's. */ brows?: string | undefined; /** The beard's; absent: the hair's. */ beard?: string | undefined };

/** Where a material's colour comes from: one of the character's, one of the layer's own, or nowhere (only fixed steps). */
export const SOURCES = ["skin", "hair", "eyes", "brows", "beard", "own", "none"] as const;
export type Source = (typeof SOURCES)[number];
/**
 * The source colour changed, in OKLab. Lightness becomes `light` times what it was, then `white` of the way to
 * white. Its colourfulness follows the lightness, at most `limit` times up, times `chroma`; its hue turns by
 * `hue` degrees. Following the lightness keeps a highlight the colour it is on: dark, red or purple hair doesn't
 * go chalky, dark skin doesn't go ashy. Shadows with a hue turn drift toward red and plum, as painted skin does.
 */
export type Shift = { light: number; white: number; chroma: number; hue: number; limit: number };
/** One step of a material: `at` is its place on the grey scale, 0 (black) to 1 (white). */
export type Step = { at: number } & (Shift | { fixed: string });
export type Material = {
  id: string;
  /** Absent for the ones every kit starts with, until renamed: the app has the words for those. */
  name?: string | undefined;
  /** One of your own: the starting material it was made from, which Reset goes back to. */
  from?: string | undefined;
  source: Source;
  /** In order along the grey scale. Colours between two steps are mixed. */
  steps: Step[];
  /** Where on the grey scale the picked colour itself sits: the grey to start painting with. */
  base: number;
  /** How see-through the whole layer is shown. */
  opacity: number;
  /** Darkens what is under it (ink on skin) instead of covering it. */
  multiply?: boolean | undefined;
  /** Only for a layer that keeps its colours (see `keptAs`): how it is mixed with what is under it. */
  blend?: Blend | undefined;
  /** The greys offered as swatches, dark to light. A named one has a job (the line, the base). */
  shades: Shade[];
};
export type Shade = { at: number; name?: string | undefined };
export const isFixed = (s: Step): s is { at: number; fixed: string } => "fixed" in s;

type Rgb = [number, number, number];
type Stop = [at: number, colour: Rgb];

export function hexRgb(hex: string): Rgb {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [byte(a[0] + (b[0] - a[0]) * t), byte(a[1] + (b[1] - a[1]) * t), byte(a[2] + (b[2] - a[2]) * t)];

/** A ramp's fixed points filled in to 256 colours (RGBA bytes), grey 0 first: what the shader looks colours up in. */
function build(stops: Stop[]): Uint8Array {
  const out = new Uint8Array(256 * 4);
  let seg = 0;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    while (seg < stops.length - 2 && t > stops[seg + 1]![0]) seg++;
    const [t0, c0] = stops[seg]!, [t1, c1] = stops[seg + 1]!;
    out.set([...mix(c0, c1, t1 === t0 ? 0 : Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))), 255], i * 4);
  }
  return out;
}

// ----- OKLab: a colour space where "darker" and "a little redder" mean what the eye sees -----
type Lab = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function rgbLab([r8, g8, b8]: Rgb): Lab {
  const r = toLinear(r8 / 255), g = toLinear(g8 / 255), b = toLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function labRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const out = (v: number) => byte(toGamma(Math.min(1, Math.max(0, v))) * 255);
  return [out(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), out(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), out(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
/** The source colour after a step's changes. */
function shifted(base: Rgb, s: Shift): Rgb {
  if (s.light === 1 && s.white === 0 && s.chroma === 1 && s.hue === 0) return base;
  const [L, a, b] = rgbLab(base);
  const L2 = Math.min(0.97, L * s.light + (1 - L) * s.white);
  const grown = s.white === 0 ? s.light : L > 0 ? L2 / L : 1;
  const C = Math.hypot(a, b) * Math.min(s.limit, grown) * s.chroma, h = Math.atan2(b, a) + (s.hue * Math.PI) / 180;
  return labRgb([L2, C * Math.cos(h), C * Math.sin(h)]);
}

const LIMIT = 1.3;
const step = (at: number, light: number, chroma: number, hue: number, white = 0, limit = LIMIT): Step => ({ at, light, white, chroma, hue, limit });
/** The picked colour as it is. */
const picked = (at: number): Step => step(at, 1, 1, 0);
const fixed = (at: number, colour: string): Step => ({ at, fixed: colour });
const shades = (...list: [at: number, name?: string][]): Shade[] => list.map(([at, name]) => (name ? { at, name } : { at }));

/** Hair's steps, which eyebrows, beards and a layer's own colour start from too. */
const HAIR = {
  steps: [step(0, 0.24, 0.9, -16), step(0.24, 0.56, 1.1, -8), picked(0.54), step(0.76, 1.15, 1, 6, 0.1, 1.5), step(0.94, 1.3, 0.75, 10, 0.3, 1.25), step(1, 1.3, 0.75, 10, 0.3, 1.25)],
  base: 0.54,
  opacity: 1,
  shades: shades([0.04, "darkest"], [0.24, "shadow"], [0.39], [0.54, "base"], [0.65], [0.76, "light"], [0.85], [0.94, "shine"]),
};
/** The materials every kit starts with. A step's place is what the grey in a drawing means, so places are best left alone. */
export const DEFAULT_MATERIALS: readonly Material[] = [
  {
    id: "skin", source: "skin", base: 0.86, opacity: 1,
    steps: [step(0, 0.2, 0.9, -28), step(0.32, 0.35, 1.1, -22), step(0.55, 0.58, 1.2, -14), step(0.7, 0.79, 1.18, -8), step(0.79, 0.9, 1.1, -4), picked(0.86), step(0.94, 1.06, 0.9, 8, 0.16), step(1, 1.06, 0.9, 8, 0.16)],
    shades: shades([0.32, "line"], [0.44], [0.55, "deepShadow"], [0.63], [0.7, "shadow"], [0.79, "softShadow"], [0.86, "base"], [0.9], [0.94, "highlight"]),
  },
  {
    // Shadows and lines laid over skin (a nose): its lightest grey is still a soft shadow, so it never leaves a seam.
    id: "shadow", source: "skin", base: 0.84, opacity: 0.88,
    steps: [step(0, 0.35, 1.1, -22), step(0.42, 0.65, 1.2, -12), step(0.84, 0.84, 1.14, -6), step(1, 0.84, 1.14, -6)],
    shades: shades([0.04, "line"], [0.21], [0.42, "shadow"], [0.56], [0.7], [0.84, "softShadow"]),
  },
  {
    // A rosier, slightly darker shade of the skin.
    id: "lips", source: "skin", base: 0.68, opacity: 0.94,
    steps: [step(0, 0.356, 0.981, -14, 0.039), step(0.35, 0.599, 1.162, -20, 0.007), step(0.68, 0.826, 1.194, -16.3), step(0.92, 0.91, 1.082, -10, 0.003), step(1, 0.91, 1.082, -10, 0.003)],
    shades: shades([0.08, "line"], [0.35, "shadow"], [0.52], [0.68, "base"], [0.8], [0.92, "gloss"]),
  },
  { id: "hair", source: "hair", ...HAIR },
  { id: "brows", source: "brows", ...HAIR },
  { id: "beard", source: "beard", ...HAIR },
  {
    // The iris: its lightest grey is a white catchlight.
    id: "eyes", source: "eyes", base: 0.62, opacity: 0.92,
    steps: [step(0, 0.388, 0.93, -6.4, 0.064), step(0.35, 0.388, 0.93, -6.4, 0.064), picked(0.62), step(0.88, 0.967, 0.449, 7, 0.508, 1.5), fixed(1, "#ffffff")],
    shades: shades([0.2, "darkest"], [0.48], [0.62, "base"], [0.75], [0.88, "light"], [1, "catchlight"]),
  },
  {
    // The white of the eye: mostly light greys, which stay near the picked colour, so a black or amber one is shaded too.
    id: "whites", source: "own", base: 0.9, opacity: 1,
    steps: [step(0, 0.3, 1.1, -6), step(0.4, 0.62, 1.2, -6), step(0.72, 0.84, 1.15, -4), picked(0.9), step(1, 1.04, 0.9, 0, 0.12)],
    shades: shades([0.2, "darkest"], [0.4, "deepShadow"], [0.6, "shadow"], [0.76, "softShadow"], [0.9, "base"], [1, "highlight"]),
  },
  {
    // The pupil: near black as it is, with room above for a glow.
    id: "pupil", source: "own", base: 0.3, opacity: 1,
    steps: [step(0, 0.4, 0.9, -8), picked(0.3), step(0.65, 1.2, 1.1, 4, 0.12, 1.5), step(1, 1.3, 0.8, 8, 0.4)],
    shades: shades([0.05, "darkest"], [0.3, "base"], [0.48], [0.65, "light"], [0.85, "shine"], [1, "highlight"]),
  },
  { id: "own", source: "own", ...HAIR },
  // Three for clothes. They share the own colour's base, so a drawing can go from one to another.
  {
    // Matte: the light spreads and never shines.
    id: "fabric", source: "own", base: 0.54, opacity: 1,
    steps: [step(0, 0.3, 1, -8), step(0.24, 0.64, 1.05, -5), picked(0.54), step(0.76, 1.05, 0.97, 2, 0.04), step(1, 1.09, 0.92, 4, 0.09)],
    shades: shades([0.04, "darkest"], [0.24, "shadow"], [0.39], [0.54, "base"], [0.65], [0.76, "light"], [1, "highlight"]),
  },
  {
    // Deep folds and a soft shine.
    id: "leather", source: "own", base: 0.54, opacity: 1,
    steps: [step(0, 0.16, 0.8, -10), step(0.24, 0.46, 1.08, -8), picked(0.54), step(0.76, 1.1, 1, 4, 0.05), step(0.88, 1.2, 0.85, 6, 0.18), step(0.96, 1.3, 0.55, 8, 0.4), step(1, 1.3, 0.55, 8, 0.4)],
    shades: shades([0.04, "darkest"], [0.24, "shadow"], [0.39], [0.54, "base"], [0.65], [0.76, "light"], [0.88, "highlight"], [0.96, "shine"]),
  },
  {
    // Near black to near white, the shine losing the metal's colour.
    id: "metal", source: "own", base: 0.54, opacity: 1,
    steps: [step(0, 0.1, 0.7, -6), step(0.24, 0.4, 0.85, -6), step(0.4, 0.7, 0.95, -3), picked(0.54), step(0.7, 1.15, 0.9, 3, 0.15), step(0.84, 1.25, 0.6, 5, 0.5), step(0.94, 1.3, 0.25, 6, 0.85), step(1, 1.3, 0.25, 6, 0.85)],
    shades: shades([0.04, "darkest"], [0.24, "shadow"], [0.4, "softShadow"], [0.54, "base"], [0.7, "light"], [0.84, "highlight"], [0.94, "shine"]),
  },
  {
    // Never coloured: eye whites and lashes, from near black to warm white.
    id: "plain", source: "none", base: 0.84, opacity: 1,
    steps: [fixed(0, "#0f0d0f"), fixed(0.35, "#292426"), fixed(0.6, "#6b6361"), fixed(0.84, "#d6cfc9"), fixed(0.96, "#ede6e0"), fixed(1, "#faf7f2")],
    shades: shades([0.02, "line"], [0.35, "shadow"], [0.6], [0.72], [0.84, "base"], [0.96, "light"], [1, "white"]),
  },
  {
    // Ink on the skin (a tattoo): the skin's shading shows through.
    id: "ink", source: "none", base: 0.2, opacity: 0.78, multiply: true,
    steps: [fixed(0, "#000000"), fixed(1, "#ffffff")],
    shades: shades([0.05, "darkest"], [0.2, "base"], [0.4], [0.6], [0.8, "light"]),
  },
  {
    // Soft makeup mask (blush, eye makeup): coverage in alpha, tinted by a makeup colour and blended with skin.
    id: "makeup", source: "own", base: 1, opacity: 1, blend: "skin-makeup",
    steps: [picked(0), picked(1)],
    shades: shades([1, "base"]),
  },
  {
    // Satin lipstick (paired with a mouth's sculpted shading): rich shadows and a satin lower-lip highlight across every shade.
    id: "lipstick", source: "own", base: 0.68, opacity: 0.96,
    steps: [step(0, 0.3, 0.95, -8), step(0.35, 0.64, 1.08, -5), picked(0.68), step(0.92, 1.18, 0.72, 4, 0.28, 1.35), step(1, 1.24, 0.65, 4, 0.34, 1.35)],
    shades: shades([0.08, "line"], [0.35, "shadow"], [0.52], [0.68, "base"], [0.8], [0.92, "gloss"]),
  },
];

/**
 * What a layer that keeps its pictures' own colours is shown as, in place of a material: no colour is looked up, only
 * these say how solid it is and how it is mixed with what is under it. Never among a kit's materials.
 */
export const KEPT: Material = { id: "keep", source: "none", base: 0.2, opacity: 1, steps: [fixed(0, "#000000"), fixed(1, "#ffffff")], shades: shades([0.2, "base"]) };
export const keptAs = (blend: Blend = "normal", opacity = 1): Material => (blend === "normal" && opacity === 1 ? KEPT : { ...KEPT, blend, opacity });
export const blendOf = (m: Material): Blend => m.blend ?? (m.multiply ? "multiply" : "normal");
export const isKept = (m: Material) => m.id === KEPT.id;

const num = (v: unknown, min: number, max: number, otherwise: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : otherwise);
const FIELDS = ["id", "name", "from", "source", "steps", "base", "opacity", "multiply", "blend", "shades"];
const HEX = /^#[0-9a-f]{6}$/i;
/** Saved materials, made whole: what can't be read is left out, and every default that is missing is put back. */
export function readMaterials(v: unknown): Material[] {
  const read = (Array.isArray(v) ? (v as Partial<Material>[]) : []).flatMap((m): Material[] => {
    if (!m || typeof m !== "object" || typeof m.id !== "string" || !m.id || !SOURCES.includes(m.source as Source) || !Array.isArray(m.steps)) return [];
    const steps = (m.steps as (Partial<Shift> & { at?: unknown; fixed?: unknown })[]).filter((s) => !!s && typeof s === "object" && typeof s.at === "number").map((s): Step => {
      const at = num(s.at, 0, 1, 0);
      if (typeof s.fixed === "string" && HEX.test(s.fixed)) return { at, fixed: s.fixed };
      return { at, light: num(s.light, 0, 4, 1), white: num(s.white, 0, 1, 0), chroma: num(s.chroma, 0, 4, 1), hue: num(s.hue, -180, 180, 0), limit: num(s.limit, 0, 10, LIMIT) };
    }).sort((a, b) => a.at - b.at);
    if (steps.length < 2) return [];
    const base = num(m.base, 0, 1, 0.5);
    const list = (Array.isArray(m.shades) ? m.shades : []).filter((s) => !!s && typeof s.at === "number").map((s): Shade => ({ at: num(s.at, 0, 1, 0), ...(typeof s.name === "string" ? { name: s.name } : {}) }));
    const more = Object.fromEntries(Object.entries(m).filter(([k]) => !FIELDS.includes(k)));
    return [{ ...more, id: m.id, ...(typeof m.name === "string" && m.name ? { name: m.name } : {}), ...(typeof m.from === "string" ? { from: m.from } : {}), source: m.source as Source, steps, base, opacity: num(m.opacity, 0, 1, 1), ...(m.multiply === true ? { multiply: true } : {}), ...(isBlend(m.blend) && m.blend !== "normal" ? { blend: m.blend } : {}), shades: list.length ? list : [{ at: base, name: "base" }] }];
  });
  const found = read.filter((m, i) => read.findIndex((x) => x.id === m.id) === i);
  return [...DEFAULT_MATERIALS.map((d) => found.find((m) => m.id === d.id) ?? d), ...found.filter((m) => !DEFAULT_MATERIALS.some((d) => d.id === m.id))];
}

/** Grey shown as it is kept: the "ramp" of the plain grey view. */
export const GREY = build([[0, [0, 0, 0]], [1, [255, 255, 255]]]);

/** The colour a layer with a colour of its own has until one is picked. */
export const OWN_COLOUR = "#b9a063";
/** The colour a material is worked out from; nothing for one that takes none. */
export const sourceColour = (material: Material, c: Colours, own?: string): string => {
  switch (material.source) {
    case "own": return own ?? OWN_COLOUR;
    case "brows": return c.brows ?? c.hair;
    case "beard": return c.beard ?? c.hair;
    case "none": return "";
    default: return c[material.source];
  }
};
// bounded: a material's ramps go with it when it is changed, and are emptied at 300 (dragging in a colour picker makes one per colour passed)
const cache = new WeakMap<Material, Map<string, Uint8Array>>();
/** The ramp a material is shown through, for a character's colours. Never change a material in place: a changed one is a new object. */
export function rampOf(material: Material, c: Colours, own?: string): Uint8Array {
  const colour = sourceColour(material, c, own);
  let known = cache.get(material);
  if (!known) cache.set(material, (known = new Map()));
  let r = known.get(colour);
  if (!r) {
    const base = colour ? hexRgb(colour) : ([0, 0, 0] as Rgb);
    if (known.size >= 300) known.clear();
    known.set(colour, (r = build(material.steps.map((s) => [s.at, isFixed(s) ? hexRgb(s.fixed) : shifted(base, s)]))));
  }
  return r;
}

/** One colour of a ramp, as CSS. */
export function rampCss(ramp: Uint8Array, grey: number): string {
  const i = Math.min(255, Math.max(0, Math.round(grey))) * 4;
  return `rgb(${ramp[i]},${ramp[i + 1]},${ramp[i + 2]})`;
}

/** One colour of a ramp, as "#rrggbb". */
export const rampHex = (ramp: Uint8Array, grey: number): string => {
  const i = Math.min(255, Math.max(0, Math.round(grey))) * 4;
  return `#${[ramp[i]!, ramp[i + 1]!, ramp[i + 2]!].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** The whole ramp as a CSS gradient, left = shadow. */
export function rampGradient(ramp: Uint8Array): string {
  const parts = [];
  for (let g = 0; g <= 255; g += 15) parts.push(`${rampCss(ramp, g)} ${((g / 255) * 100).toFixed(1)}%`);
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
