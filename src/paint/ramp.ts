/**
 * Colour ramps: a layer is kept as grey (dark = shadow, light = highlight) and shown through a ramp worked out from
 * ONE picked colour, so any skin, hair or eye colour gets painted-looking shadows and highlights instead of a flat
 * tint. What a layer's grey means is its **palette**, and a palette is data, kept in the kit: which colour it
 * takes, and shades along the grey scale, each that colour shifted in OKLab or a fixed colour. DEFAULT_MATERIALS is
 * what a kit starts with; nothing in here knows one material from another.
 * No screens or React in here: Pixel Forge can take this file as it is.
 */
import { isBlend, type Blend } from "./blend";

export type ColourRamp = { shades: Shade[]; base: string };
export type Tone = { id: string; name: string; colour: string; ramp?: ColourRamp | undefined };

export function seedRamp(template: ColourRamp): ColourRamp {
  return { base: template.base, shades: template.shades.map((s) => ({ ...s })) };
}

/** A colour owns its stops. The palette template seeds new colours only. */
export function rampMaterial(material: Material, id?: string): Material {
  const ramp = material.colours?.find((c) => c.id === id)?.ramp;
  return ramp ? { ...material, ...ramp } : material;
}
/**
 * The source colour changed, in OKLab. Lightness becomes `light` times what it was, then `white` of the way to
 * white. Its colourfulness follows the lightness, at most `limit` times up, times `chroma`; its hue turns by
 * `hue` degrees. Following the lightness keeps a highlight the colour it is on: dark, red or purple hair doesn't
 * go chalky, dark skin doesn't go ashy. Shadows with a hue turn drift toward red and plum, as painted skin does.
 */
export type Shift = { light: number; white: number; chroma: number; hue: number; limit: number };
/**
 * One shade of a palette: `at` is the grey it is painted with, 0 (black) to 1 (white), and it is either the picked
 * colour changed or a colour of its own. The ones every kit starts with have their words in the app until renamed.
 */
export type Shade = { id: string; name?: string | undefined; at: number } & (Shift | { fixed: string });
/** What is changed on a shade, each -1 to 1: darker or lighter, muted or vivid, cooler or warmer. */
export const SLIDERS = ["value", "saturation", "temperature"] as const;
export type Change = Record<(typeof SLIDERS)[number], number>;
/** Only the shades that are changed, by their id. */
export type Changes = Record<string, Change>;
/** How many shades a palette can have. */
export const MIN_SHADES = 2, MAX_SHADES = 9;
/**
 * A palette: the colours a character can have in it (its rows), and the shades each is painted with.
 * A layer is coloured by one palette. One with no colours of its own and following none has one look.
 */
export type Palette = {
  id: string;
  /** Absent for the ones every kit starts with, until renamed: the app has the words for those. */
  name?: string | undefined;
  /** One of your own: the starting palette it was made from. */
  from?: string | undefined;
  /** Its own colours to choose from. Absent: it follows another palette, or has one look. */
  colours?: Tone[] | undefined;
  /** The id of the palette whose colours it takes: its own shades, and the same choice until a character has one of its own for it. */
  follows?: string | undefined;
  /** Every layer in it has a choice of its own (a coat and a hat); absent: one choice for the whole character. */
  each?: true | undefined;
  /** Most characters have its first colour (the white of an eye): Random picks another only now and then. */
  usual?: true | undefined;
  /** Dark to light. Colours between two shades are mixed; before the first and after the last, the colour stays. */
  shades: Shade[];
  /** The id of the shade that is the picked colour itself: the grey painting starts on. */
  base: string;
  /** What was changed on top of the shades: for every colour, and for one colour (by its id) on top of that. Absent: nothing. */
  tune?: { all?: Changes | undefined; colours?: Record<string, Changes> | undefined } | undefined;
  /** How see-through the whole layer is shown. */
  opacity: number;
  /** How it is mixed with what is under it. Absent: normal. */
  blend?: Blend | undefined;
};
/** The older word, still used all over: a palette's shades were a material. */
export type Material = Palette;
export const isFixed = (s: Shade): s is Shade & { fixed: string } => "fixed" in s;
/** The grey the picked colour itself sits on. */
export const baseAt = (m: Palette): number => (m.shades.find((s) => s.id === m.base) ?? m.shades[0]!).at;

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
/** Red, green and blue in linear light; outside 0–1 where no screen can show the colour. */
function labLinear([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function labRgb(lab: Lab): Rgb {
  const [r, g, b] = labLinear(lab), out = (v: number) => byte(toGamma(Math.min(1, Math.max(0, v))) * 255);
  return [out(r), out(g), out(b)];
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

// ----- tuning: changes laid over a shade's finished colour, so they work on any colour, fixed ones too -----
const NONE: Change = { value: 0, saturation: 0, temperature: 0 };
/** A shade's change for a colour: everyone's and its own together. */
const changeAt = (m: Material, id: string | undefined, shade: string): Change => {
  const a = m.tune?.all?.[shade] ?? NONE, b = (id !== undefined && m.tune?.colours?.[id]?.[shade]) || NONE;
  return { value: a.value + b.value, saturation: a.saturation + b.saturation, temperature: a.temperature + b.temperature };
};
const WARM = (75 * Math.PI) / 180, COOL = (295 * Math.PI) / 180;
/** A colour more muted or vivid, cooler or warmer. Value is not in here: it is where the shade is along the strip. */
function changed(colour: Rgb, by: Change): Rgb {
  if (!by.saturation && !by.temperature) return colour;
  const [L2, a, b] = rgbLab(colour), more = Math.max(0, 1 + by.saturation);
  const tint = 0.075 * Math.abs(by.temperature), hue = by.temperature > 0 ? WARM : COOL;
  const A = a * more + tint * Math.cos(hue), B = b * more + tint * Math.sin(hue);
  // Too vivid for a screen: as vivid as it can be in the same hue. Cut off instead, a warm shadow would turn red.
  const fits = (k: number) => labLinear([L2, A * k, B * k]).every((v) => v > -0.0005 && v < 1.0005);
  let k = 1;
  if (!fits(1)) { let low = 0, high = 1; for (let i = 0; i < 10; i++) { k = (low + high) / 2; if (fits(k)) low = k; else high = k; } k = low; }
  return labRgb([L2, A * k, B * k]);
}

// ----- value: where a shade is along the strip -----
/**
 * The strip is a palette's colours in one line: black, its shades dark to light, white, each the same way from the
 * next. A shade untouched is at its own spot. Value moves it along: 1 is all the way to white, -1 to black, and
 * on the way it takes the colours the strip has there. It stops short of its neighbours, so shades never cross.
 */
const GAP = 0.02;
const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** A shade's own spot on the strip, 0 (black) to 1 (white). */
const spot = (m: Material, i: number) => (i + 1) / (m.shades.length + 1);
/** Where Value puts something from its spot. */
const moved = (u: number, value: number) => { const v = within(value, -1, 1); return u + v * (v > 0 ? 1 - u : u); };
/** The Value that puts something from its spot at a place. */
const valueTo = (u: number, at: number) => (at > u ? (at - u) / (1 - u) : (at - u) / u);
/** Where every shade is along the strip for a colour: as tuned, and apart from each other whatever was kept. */
export function spotsOf(m: Material, id?: string): number[] {
  const at = m.shades.map((s, i) => moved(spot(m, i), changeAt(m, id, s.id).value));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i]!, at[i - 1]! + GAP);
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i]!, at[i + 1]! - GAP);
  return at.map((v) => within(v, 0, 1));
}
/**
 * How far a shade's Value can go, for every colour (`who` absent) or for one colour's own on top of that: up to just
 * short of the shades beside it as they are now; the first can go to black and the last to white.
 */
export function valueRoom(m: Material, who: string | undefined, shade: string): [min: number, max: number] {
  const i = m.shades.findIndex((s) => s.id === shade);
  if (i < 0) return [0, 0];
  const at = spotsOf(m, who), u = spot(m, i), shared = who === undefined ? 0 : (m.tune?.all?.[shade]?.value ?? 0);
  const low = i ? at[i - 1]! + GAP : 0, high = i < at.length - 1 ? at[i + 1]! - GAP : 1;
  // What is already kept is always within reach: a shade pushed by its neighbour can still be let go.
  return [Math.max(-1, Math.min(0, valueTo(u, Math.min(low, u)) - shared)), Math.min(1, Math.max(0, valueTo(u, Math.max(high, u)) - shared))];
}
/** The colour the strip has at a place: `own` are the shades' own colours, in order. */
function stripAt(own: readonly Rgb[], at: number): Rgb {
  const line: Rgb[] = [[0, 0, 0], ...own, [255, 255, 255]], x = within(at, 0, 1) * (line.length - 1), k = Math.min(line.length - 2, Math.floor(x));
  return mix(line[k]!, line[k + 1]!, x - k);
}

const LIMIT = 1.3;
type Colouring = Shift | { fixed: string };
const shift = (light: number, chroma: number, hue: number, white = 0, limit = LIMIT): Shift => ({ light, white, chroma, hue, limit });
/** The picked colour as it is. */
const PICKED = shift(1, 1, 0);
const fixed = (colour: string): Colouring => ({ fixed: colour });
/** Halfway (`t`) between two shades' colourings: both the picked colour changed, or both fixed. */
export function between(a: Shade, b: Shade, t: number): Colouring {
  if (isFixed(a) || isFixed(b)) {
    const hex = (x: Shade) => hexRgb(isFixed(x) ? x.fixed : "#808080");
    return { fixed: `#${mix(hex(a), hex(b), t).map((v) => v.toString(16).padStart(2, "0")).join("")}` };
  }
  const mixed = (k: keyof Shift) => a[k] + (b[k] - a[k]) * t;
  return { light: mixed("light"), white: mixed("white"), chroma: mixed("chroma"), hue: mixed("hue"), limit: mixed("limit") };
}
/** Shades from their ids, greys and colourings, dark to light. No colouring: halfway between its neighbours'. */
function shades(...all: (readonly [id: string, at: number, colouring?: Colouring])[]): Shade[] {
  const given = all.flatMap(([id, at, c]): Shade[] => (c ? [{ id, at, ...c }] : []));
  return all.map(([id, at, c]): Shade => {
    if (c) return { id, at, ...c };
    const a = given.filter((x) => x.at < at).at(-1)!, b = given.find((x) => x.at > at)!;
    return { id, at, ...between(a, b, (at - a.at) / (b.at - a.at)) };
  });
}

/** Hair's shades, which eyebrows, beards and a layer's own colour start from too. */
type Named = readonly (readonly [name: string, hex: string])[];
const coloursOf = (list: string, start: Named): Tone[] => start.map(([name, colour]) => ({ id: `${list}-${colour.slice(1).toLowerCase()}`, name, colour }));
/** The colours a new kit has, by the list they were once kept in: the ids stay as they were. */
const START = {
  skin: [{ id: "pale", name: "Pale", colour: "#f4d8c8" }, { id: "medium", name: "Medium", colour: "#c89068" }, { id: "brown", name: "Brown", colour: "#8a5a3c" }, { id: "deep", name: "Deep", colour: "#45271b" }],
  hair: coloursOf("hair", [["Brown", "#4a3022"], ["Black", "#242026"], ["Auburn", "#9e4324"], ["Blonde", "#c99b52"]]),
  eyes: coloursOf("eyes", [["Green", "#3c8c5c"], ["Blue", "#4b7cb5"], ["Brown", "#7a5332"], ["Amber", "#c4822e"]]),
  eyeball: coloursOf("eyeball", [["Natural", "#ece6e0"], ["Bloodshot", "#e0b4ae"], ["Amber", "#e0c581"], ["Black", "#2c2634"]]),
  pupil: coloursOf("pupil", [["Dark", "#120e12"], ["Crimson", "#7c1a20"], ["Golden", "#c9962e"], ["Pale", "#d8d4d0"]]),
  clothes: coloursOf("clothes", [["Blue", "#35507f"], ["Red", "#a83840"], ["Cream", "#e8e4dc"], ["Charcoal", "#2b2b33"]]),
  headwear: coloursOf("headwear", [["Plum", "#5a3d66"], ["Rust", "#7a3b34"], ["Slate", "#324c5c"], ["Moss", "#3e5942"]]),
  accessories: coloursOf("accessories", [["Gold", "#b9a063"], ["Copper", "#c9803a"], ["Red", "#a83840"], ["Charcoal", "#2b2b33"]]),
  makeup: coloursOf("makeup", [["Rose", "#a65152"], ["Berry", "#8c2f39"], ["Wine", "#591a26"], ["Terracotta", "#9c5844"]]),
} satisfies Record<string, Tone[]>;
const HAIR = {
  shades: shades(["occlusion", 0, shift(0.24, 0.9, -16)], ["core", 0.24, shift(0.56, 1.1, -8)], ["halftone", 0.39], ["base", 0.54, PICKED], ["highlight", 0.76, shift(1.15, 1, 6, 0.1, 1.5)], ["shine", 0.94, shift(1.3, 0.75, 10, 0.3, 1.25)]),
  base: "base",
  opacity: 1,
};
/** The palettes every kit starts with. A shade's grey is what that grey means in a drawing, so it is given once and stays. */
const templates: readonly Material[] = [
  {
    id: "skin", colours: START.skin, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.2, 0.9, -28)], ["line", 0.32, shift(0.35, 1.1, -22)], ["core", 0.55, shift(0.58, 1.2, -14)], ["shadow", 0.7, shift(0.79, 1.18, -8)], ["halftone", 0.79, shift(0.9, 1.1, -4)], ["base", 0.86, PICKED], ["highlight", 0.94, shift(1.06, 0.9, 8, 0.16)]),
  },
  {
    // Shadows and lines laid over skin (a nose): its lightest grey is still a soft shadow, so it never leaves a seam.
    id: "shadow", follows: "skin", base: "base", opacity: 0.88,
    shades: shades(["occlusion", 0, shift(0.35, 1.1, -22)], ["core", 0.42, shift(0.65, 1.2, -12)], ["base", 0.84, shift(0.84, 1.14, -6)]),
  },
  {
    // A rosier, slightly darker shade of the skin.
    id: "lips", follows: "skin", base: "base", opacity: 0.94,
    shades: shades(["occlusion", 0, shift(0.356, 0.981, -14, 0.039)], ["core", 0.35, shift(0.599, 1.162, -20, 0.007)], ["halftone", 0.52], ["base", 0.68, shift(0.826, 1.194, -16.3)], ["highlight", 0.92, shift(0.91, 1.082, -10, 0.003)]),
  },
  { id: "hair", colours: START.hair, ...HAIR },
  { id: "brows", follows: "hair", ...HAIR },
  { id: "beard", follows: "hair", ...HAIR },
  {
    // The iris: its lightest grey is a white catchlight.
    id: "eyes", colours: START.eyes, base: "base", opacity: 0.92,
    shades: shades(["occlusion", 0, shift(0.388, 0.93, -6.4, 0.064)], ["core", 0.35, shift(0.388, 0.93, -6.4, 0.064)], ["base", 0.62, PICKED], ["highlight", 0.88, shift(0.967, 0.449, 7, 0.508, 1.5)], ["catchlight", 1, fixed("#ffffff")]),
  },
  {
    // The white of the eye: mostly light greys, which stay near the picked colour, so a black or amber one is shaded too.
    id: "whites", colours: START.eyeball, usual: true, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.3, 1.1, -6)], ["core", 0.4, shift(0.62, 1.2, -6)], ["halftone", 0.72, shift(0.84, 1.15, -4)], ["base", 0.9, PICKED], ["highlight", 1, shift(1.04, 0.9, 0, 0.12)]),
  },
  {
    // The pupil: near black as it is, with room above for a glow.
    id: "pupil", colours: START.pupil, usual: true, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.4, 0.9, -8)], ["base", 0.3, PICKED], ["light", 0.65, shift(1.2, 1.1, 4, 0.12, 1.5)], ["highlight", 1, shift(1.3, 0.8, 8, 0.4)]),
  },
  { id: "own", colours: START.clothes, each: true, ...HAIR },
  // Three for clothes. They share the own colour's base, so a drawing can go from one to another.
  {
    // Matte: the light spreads and never shines.
    id: "fabric", colours: START.clothes, each: true, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.3, 1, -8)], ["core", 0.24, shift(0.64, 1.05, -5)], ["halftone", 0.39], ["base", 0.54, PICKED], ["light", 0.76, shift(1.05, 0.97, 2, 0.04)], ["highlight", 1, shift(1.09, 0.92, 4, 0.09)]),
  },
  {
    // Deep folds and a soft shine.
    id: "leather", colours: START.clothes, each: true, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.16, 0.8, -10)], ["core", 0.24, shift(0.46, 1.08, -8)], ["halftone", 0.39], ["base", 0.54, PICKED], ["light", 0.76, shift(1.1, 1, 4, 0.05)], ["highlight", 0.88, shift(1.2, 0.85, 6, 0.18)], ["shine", 0.96, shift(1.3, 0.55, 8, 0.4)]),
  },
  {
    // Near black to near white, the shine losing the metal's colour.
    id: "metal", colours: START.clothes, each: true, base: "base", opacity: 1,
    shades: shades(["occlusion", 0, shift(0.1, 0.7, -6)], ["core", 0.24, shift(0.4, 0.85, -6)], ["halftone", 0.4, shift(0.7, 0.95, -3)], ["base", 0.54, PICKED], ["light", 0.7, shift(1.15, 0.9, 3, 0.15)], ["highlight", 0.84, shift(1.25, 0.6, 5, 0.5)], ["shine", 0.94, shift(1.3, 0.25, 6, 0.85)]),
  },
  {
    // Never coloured: eye whites and lashes, from near black to warm white.
    id: "plain", base: "base", opacity: 1,
    shades: shades(["occlusion", 0, fixed("#0f0d0f")], ["core", 0.35, fixed("#292426")], ["halftone", 0.6, fixed("#6b6361")], ["base", 0.84, fixed("#d6cfc9")], ["light", 0.96, fixed("#ede6e0")], ["highlight", 1, fixed("#faf7f2")]),
  },
  {
    // Ink on the skin (a tattoo): the skin's shading shows through.
    id: "ink", base: "base", opacity: 0.78, blend: "multiply",
    shades: shades(["black", 0, fixed("#000000")], ["base", 0.2], ["white", 1, fixed("#ffffff")]),
  },
  {
    // Blush, eye makeup: how much is painted is how strongly it covers, and it is blended with the skin. Soft shades, no shine.
    id: "makeup", colours: START.makeup, each: true, usual: true, base: "base", opacity: 1, blend: "skin-makeup",
    shades: shades(["occlusion", 0, shift(0.35, 1, -6)], ["core", 0.28, shift(0.66, 1.04, -4)], ["halftone", 0.44], ["base", 0.6, PICKED], ["highlight", 0.84, shift(1.15, 0.88, 3, 0.15)], ["light", 1, shift(1.22, 0.8, 4, 0.25)]),
  },
  {
    // Satin lipstick (paired with a mouth's sculpted shading): rich shadows and a satin lower-lip highlight across every shade.
    id: "lipstick", colours: START.makeup, usual: true, base: "base", opacity: 0.96,
    shades: shades(["occlusion", 0, shift(0.3, 0.95, -8)], ["core", 0.35, shift(0.64, 1.08, -5)], ["halftone", 0.52], ["base", 0.68, PICKED], ["highlight", 0.92, shift(1.18, 0.72, 4, 0.28, 1.35)], ["light", 1, shift(1.24, 0.65, 4, 0.34, 1.35)]),
  },
  // Clothes' shades with other colours to choose from.
  { id: "accessories", from: "own", colours: START.accessories, each: true, ...HAIR },
  { id: "headwear", from: "own", colours: START.headwear, each: true, ...HAIR },
];

/**
 * What a layer that keeps its pictures' own colours is shown as, in place of a material: no colour is looked up, only
 * these say how solid it is and how it is mixed with what is under it. Never among a kit's materials.
 */
export const DEFAULT_MATERIALS: readonly Material[] = templates.map((m) =>
  m.colours ? { ...m, colours: m.colours.map((c) => ({ ...c, ramp: seedRamp(m) })) } : m,
);
export const KEPT: Material = { id: "keep", base: "base", opacity: 1, shades: shades(["black", 0, fixed("#000000")], ["base", 0.2], ["white", 1, fixed("#ffffff")]) };
export const keptAs = (blend: Blend = "normal", opacity = 1): Material => (blend === "normal" && opacity === 1 ? KEPT : { ...KEPT, blend, opacity });
export const blendOf = (m: Material): Blend => m.blend ?? "normal";
export const isKept = (m: Material) => m.id === KEPT.id;

const num = (v: unknown, min: number, max: number, otherwise: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : otherwise);
const FIELDS = ["id", "name", "from", "colours", "follows", "each", "usual", "player", "shades", "base", "opacity", "blend", "tune"];
const HEX = /^#[0-9a-f]{6}$/i;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Saved changes without what can't be read or changes nothing; nothing where none are left. */
function readChanges(v: unknown): Changes | undefined {
  if (!isObj(v)) return undefined;
  const read = Object.entries(v).flatMap(([shade, c]) => {
    if (!isObj(c)) return [];
    const by = { value: num(c["value"], -1, 1, 0), saturation: num(c["saturation"], -1, 1, 0), temperature: num(c["temperature"], -1, 1, 0) };
    return by.value || by.saturation || by.temperature ? [[shade, by] as const] : [];
  });
  return read.length ? Object.fromEntries(read) : undefined;
}
/** What was tuned, made whole; nothing where nothing was. */
export function readTune(v: unknown): Material["tune"] {
  if (!isObj(v)) return undefined;
  const all = readChanges(v["all"]), colours = Object.entries(isObj(v["colours"]) ? v["colours"] : {}).flatMap(([id, c]) => { const read = readChanges(c); return read ? [[id, read] as const] : []; });
  return all || colours.length ? { ...(all ? { all } : {}), ...(colours.length ? { colours: Object.fromEntries(colours) } : {}) } : undefined;
}
/** A saved palette's colours, or what it follows: colours that can't be read are left out, and the same id twice is once. */
function rows(m: Partial<Palette>): Pick<Palette, "colours" | "follows" | "each" | "usual"> {
  const colours = (Array.isArray(m.colours) ? m.colours : []).filter((c, i, all) => !!c && typeof c.id === "string" && !!c.id && typeof c.colour === "string" && HEX.test(c.colour) && all.findIndex((x) => x?.id === c.id) === i).map((c) => ({ id: c.id, name: String(c.name ?? ""), colour: c.colour }));
  return { ...(colours.length ? { colours } : typeof m.follows === "string" && m.follows && m.follows !== m.id ? { follows: m.follows } : {}), ...(m.each === true ? { each: true } : {}), ...(m.usual === true ? { usual: true } : {}) };
}
/** Saved palettes, made whole: what can't be read is left out, and every default that is missing is put back. */
export function readMaterials(v: unknown): Material[] {
  const read = (Array.isArray(v) ? (v as Partial<Material>[]) : []).flatMap((m): Material[] => {
    if (!m || typeof m !== "object" || typeof m.id !== "string" || !m.id || !Array.isArray(m.shades)) return [];
    const all = (m.shades as (Partial<Shift> & { id?: unknown; at?: unknown; name?: unknown; fixed?: unknown })[]).filter((s) => !!s && typeof s === "object" && typeof s.at === "number" && typeof s.id === "string" && !!s.id).map((s): Shade => {
      const at = num(s.at, 0, 1, 0), its = { id: s.id as string, ...(typeof s.name === "string" && s.name ? { name: s.name } : {}), at };
      if (typeof s.fixed === "string" && HEX.test(s.fixed)) return { ...its, fixed: s.fixed };
      return { ...its, light: num(s.light, 0, 4, 1), white: num(s.white, 0, 1, 0), chroma: num(s.chroma, 0, 4, 1), hue: num(s.hue, -180, 180, 0), limit: num(s.limit, 0, 10, LIMIT) };
    }).sort((a, b) => a.at - b.at);
    const shades = all.filter((s, i) => all.findIndex((x) => x.id === s.id) === i).slice(0, MAX_SHADES);
    if (shades.length < MIN_SHADES) return [];
    const base = shades.find((s) => s.id === m.base)?.id ?? shades[Math.floor(shades.length / 2)]!.id;
    // What was tuned on a shade that is gone means nothing.
    const kept = (c: Changes | undefined) => Object.fromEntries(Object.entries(c ?? {}).filter(([id]) => shades.some((s) => s.id === id)));
    const was = readTune(m.tune), tune = was && readTune({ all: kept(was.all), colours: Object.fromEntries(Object.entries(was.colours ?? {}).map(([id, c]) => [id, c])) });
    const choices = rows(m);
    if (choices.colours) {
      choices.colours = choices.colours.map((c) => {
        const raw = m.colours?.find((x) => x?.id === c.id)?.ramp;
        const validated = raw && readMaterials([{ id: c.id, shades: raw.shades, base: raw.base }])[0];
        return { ...c, ramp: seedRamp(validated ?? { shades, base }) };
      });
    }
    const more = Object.fromEntries(Object.entries(m).filter(([k]) => !FIELDS.includes(k)));
    return [{ ...more, id: m.id, ...(typeof m.name === "string" && m.name ? { name: m.name } : {}), ...(typeof m.from === "string" ? { from: m.from } : {}), ...choices, shades, base, opacity: num(m.opacity, 0, 1, 1), ...(isBlend(m.blend) && m.blend !== "normal" ? { blend: m.blend } : {}), ...(tune ? { tune } : {}) }];
  });
  return read.filter((m, i) => read.findIndex((x) => x.id === m.id) === i);
}

/** Grey shown as it is kept: the "ramp" of the plain grey view. */
export const GREY = build([[0, [0, 0, 0]], [1, [255, 255, 255]]]);

// bounded: a material's ramps go with it when it is changed, and are emptied at 300 (dragging in a colour picker makes one per colour passed)
const cache = new WeakMap<Material, Map<string, Uint8Array>>();
/** The ramp a material is shown through, in a colour (nothing: it takes none). `id`: its colour's, for what is tuned on that one only. Never change a material in place: a changed one is a new object. */
export function rampOf(material: Material, colour = "", id?: string): Uint8Array {
  const its = id !== undefined && (material.tune?.colours?.[id] || material.colours?.some((c) => c.id === id && c.ramp)) ? id : undefined;
  const key = its === undefined ? colour : `${colour} ${its}`;
  let known = cache.get(material);
  if (!known) cache.set(material, (known = new Map()));
  let r = known.get(key);
  if (!r) {
    material = rampMaterial(material, id);
    const base = colour ? hexRgb(colour) : ([0, 0, 0] as Rgb);
    if (known.size >= 300) known.clear();
    // Every shade is a stop of its own: its colour, moved along the strip by Value, then muted or warmed.
    const own = material.shades.map((s): Rgb => (isFixed(s) ? hexRgb(s.fixed) : shifted(base, s)));
    const at = material.tune ? spotsOf(material, its) : undefined;
    known.set(key, (r = build(material.shades.map((s, i): Stop => {
      if (!at) return [s.at, own[i]!];
      const by = changeAt(material, its, s.id);
      return [s.at, changed(Math.abs(at[i]! - spot(material, i)) < 1e-9 ? own[i]! : stripAt(own, at[i]!), by)];
    }))));
  }
  return r;
}

/** One colour of a ramp, as CSS. */
export function rampCss(ramp: Uint8Array, grey: number): string {
  const i = Math.min(255, Math.max(0, Math.round(grey))) * 4;
  return `rgb(${ramp[i]},${ramp[i + 1]},${ramp[i + 2]})`;
}

/** The whole ramp as a CSS gradient, left = shadow. `--end`, where it is set: how far in from the sides black and white are. */
export function rampGradient(ramp: Uint8Array): string {
  const parts = [];
  for (let g = 0; g <= 255; g += 5) parts.push(`${rampCss(ramp, g)} calc(var(--end, 0px) + (100% - 2 * var(--end, 0px)) * ${(g / 255).toFixed(4)})`);
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
