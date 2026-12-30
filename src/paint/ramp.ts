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
/**
 * The source colour changed, in OKLab. Lightness becomes `light` times what it was, then `white` of the way to
 * white. Its colourfulness follows the lightness, at most `limit` times up, times `chroma`; its hue turns by
 * `hue` degrees. Following the lightness keeps a highlight the colour it is on: dark, red or purple hair doesn't
 * go chalky, dark skin doesn't go ashy. Shadows with a hue turn drift toward red and plum, as painted skin does.
 */
export type Shift = { light: number; white: number; chroma: number; hue: number; limit: number };
/** One point of a material: `at` is where it is on the grey scale, 0 (black) to 1 (white). Named, it is marked on the ramp. */
export type Step = { at: number; name?: string | undefined } & (Shift | { fixed: string });
/** The places a ramp is tuned at, dark to light: the same five for every material that has them. */
export const PLACES = ["occlusion", "core", "halftone", "base", "highlight"] as const;
export type Place = (typeof PLACES)[number];
/** What is changed at a place, each -1 to 1: darker or lighter, muted or vivid, cooler or warmer. */
export const SLIDERS = ["value", "saturation", "temperature"] as const;
export type Change = Record<(typeof SLIDERS)[number], number>;
/** Only the places that are changed. */
export type Changes = Partial<Record<Place, Change>>;
/**
 * A palette: the colours a character can have in it (its rows), and the shades each is painted with (its steps).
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
  /** In order along the grey scale. Colours between two steps are mixed. */
  steps: Step[];
  /** Where on the grey scale the picked colour itself sits: the grey to start painting with, and the place called Base. */
  base: number;
  /** Where the other places are; one that means nothing on this material is absent. */
  places: Partial<Record<Exclude<Place, "base">, number>>;
  /** What was changed on top of the steps: for every colour, and for one colour (by its id) on top of that. Absent: nothing. */
  tune?: { all?: Changes | undefined; colours?: Record<string, Changes> | undefined } | undefined;
  /** How see-through the whole layer is shown. */
  opacity: number;
  /** Darkens what is under it (ink on skin) instead of covering it. */
  multiply?: boolean | undefined;
  /** Only for a layer that keeps its colours (see `keptAs`): how it is mixed with what is under it. */
  blend?: Blend | undefined;
};
/** The older word, still used all over: a palette's shades were a material. */
export type Material = Palette;
/** Whether it is shown in a colour that is chosen. */
export const takesColour = (m: Palette): boolean => !!m.colours?.length || !!m.follows;
export const isFixed = (s: Step): s is { at: number; name?: string | undefined; fixed: string } => "fixed" in s;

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

// ----- tuning: changes laid over the finished steps, so they work on any colour, fixed ones too -----
/** A material's places in order along the grey scale. */
export const placesOf = (m: Material): { place: Place; at: number }[] =>
  PLACES.flatMap((place) => { const at = place === "base" ? m.base : m.places[place]; return at === undefined ? [] : [{ place, at }]; }).sort((a, b) => a.at - b.at);
const NONE: Change = { value: 0, saturation: 0, temperature: 0 };
/** A place's change for a colour: everyone's and its own together. */
const changeAt = (m: Material, id: string | undefined, place: Place): Change => {
  const a = m.tune?.all?.[place] ?? NONE, b = (id !== undefined && m.tune?.colours?.[id]?.[place]) || NONE;
  return { value: a.value + b.value, saturation: a.saturation + b.saturation, temperature: a.temperature + b.temperature };
};
const WARM = (75 * Math.PI) / 180, COOL = (295 * Math.PI) / 180;
function changed(colour: Rgb, by: Change): Rgb {
  if (!by.value && !by.saturation && !by.temperature) return colour;
  const [L, a, b] = rgbLab(colour), more = Math.max(0, 1 + by.saturation);
  // Never all the way to black or white, unless it was already nearer than that.
  const L2 = Math.min(Math.max(0.985, L), Math.max(Math.min(0.02, L), L * (1 + 0.4 * by.value)));
  const tint = 0.075 * Math.abs(by.temperature), hue = by.temperature > 0 ? WARM : COOL;
  const A = a * more + tint * Math.cos(hue), B = b * more + tint * Math.sin(hue);
  // Too vivid for a screen: as vivid as it can be in the same hue. Cut off instead, a warm shadow would turn red.
  const fits = (k: number) => labLinear([L2, A * k, B * k]).every((v) => v > -0.0005 && v < 1.0005);
  let k = 1;
  if (!fits(1)) { let low = 0, high = 1; for (let i = 0; i < 10; i++) { k = (low + high) / 2; if (fits(k)) low = k; else high = k; } k = low; }
  return labRgb([L2, A * k, B * k]);
}
/** The stops with a material's changes laid over them. Between two places a change fades from one to the other; past the last it stays. */
function tuned(stops: Stop[], m: Material, id: string | undefined): Stop[] {
  const places = placesOf(m).map((p) => ({ at: p.at, by: changeAt(m, id, p.place) }));
  if (places.every(({ by }) => !by.value && !by.saturation && !by.temperature)) return stops;
  const plain = build(stops);
  // A place between two steps gets a stop of its own, in the colour the ramp has there, or its change would miss.
  const all = [...stops, ...places.filter((p) => !stops.some(([at]) => Math.abs(at - p.at) < 1e-6)).map(({ at }): Stop => { const i = Math.round(at * 255) * 4; return [at, [plain[i]!, plain[i + 1]!, plain[i + 2]!]]; })].sort((a, b) => a[0] - b[0]);
  const last = places.at(-1)!;
  // A colour fixed beyond the highlight, on a material that takes a colour (the white catchlight in an iris), is nobody's to tune.
  const apart = (at: number) => takesColour(m) && at > last.at + 1e-6 && m.steps.some((s) => s.at === at && isFixed(s));
  return all.map(([at, colour]): Stop => {
    if (apart(at)) return [at, colour];
    const next = places.find((p) => p.at >= at - 1e-6) ?? last, before = places.filter((p) => p.at <= at + 1e-6).at(-1) ?? next;
    const t = next.at - before.at < 1e-6 ? 0 : (at - before.at) / (next.at - before.at), half = (k: keyof Change) => before.by[k] + (next.by[k] - before.by[k]) * t;
    return [at, changed(colour, { value: half("value"), saturation: half("saturation"), temperature: half("temperature") })];
  });
}

const LIMIT = 1.3;
const step = (at: number, light: number, chroma: number, hue: number, white = 0, limit = LIMIT): Step => ({ at, light, white, chroma, hue, limit });
/** The picked colour as it is. */
const picked = (at: number): Step => step(at, 1, 1, 0);
const fixed = (at: number, colour: string): Step => ({ at, fixed: colour });
const named = (name: string, s: Step): Step => ({ ...s, name });
/** Where the places other than the base are, dark to light; nothing: the material has no such place. */
const places = (occlusion?: number, core?: number, halftone?: number, highlight?: number): Material["places"] => Object.fromEntries(Object.entries({ occlusion, core, halftone, highlight }).filter(([, at]) => at !== undefined));

/** Hair's steps, which eyebrows, beards and a layer's own colour start from too. */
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
  steps: [step(0, 0.24, 0.9, -16), step(0.24, 0.56, 1.1, -8), picked(0.54), step(0.76, 1.15, 1, 6, 0.1, 1.5), named("shine", step(0.94, 1.3, 0.75, 10, 0.3, 1.25)), step(1, 1.3, 0.75, 10, 0.3, 1.25)],
  base: 0.54,
  opacity: 1,
  places: places(0, 0.24, 0.39, 0.76),
};
/** The materials every kit starts with. A step's place is what the grey in a drawing means, so places are best left alone. */
export const DEFAULT_MATERIALS: readonly Material[] = [
  {
    id: "skin", colours: START.skin, base: 0.86, opacity: 1,
    steps: [step(0, 0.2, 0.9, -28), named("line", step(0.32, 0.35, 1.1, -22)), step(0.55, 0.58, 1.2, -14), step(0.7, 0.79, 1.18, -8), step(0.79, 0.9, 1.1, -4), picked(0.86), step(0.94, 1.06, 0.9, 8, 0.16), step(1, 1.06, 0.9, 8, 0.16)],
    places: places(0, 0.55, 0.79, 0.94),
  },
  {
    // Shadows and lines laid over skin (a nose): its lightest grey is still a soft shadow, so it never leaves a seam.
    id: "shadow", follows: "skin", base: 0.84, opacity: 0.88,
    steps: [step(0, 0.35, 1.1, -22), step(0.42, 0.65, 1.2, -12), step(0.84, 0.84, 1.14, -6), step(1, 0.84, 1.14, -6)],
    places: places(0, 0.42),
  },
  {
    // A rosier, slightly darker shade of the skin.
    id: "lips", follows: "skin", base: 0.68, opacity: 0.94,
    steps: [step(0, 0.356, 0.981, -14, 0.039), step(0.35, 0.599, 1.162, -20, 0.007), step(0.68, 0.826, 1.194, -16.3), step(0.92, 0.91, 1.082, -10, 0.003), step(1, 0.91, 1.082, -10, 0.003)],
    places: places(0, 0.35, 0.52, 0.92),
  },
  { id: "hair", colours: START.hair, ...HAIR },
  { id: "brows", follows: "hair", ...HAIR },
  { id: "beard", follows: "hair", ...HAIR },
  {
    // The iris: its lightest grey is a white catchlight.
    id: "eyes", colours: START.eyes, base: 0.62, opacity: 0.92,
    steps: [step(0, 0.388, 0.93, -6.4, 0.064), step(0.35, 0.388, 0.93, -6.4, 0.064), picked(0.62), step(0.88, 0.967, 0.449, 7, 0.508, 1.5), named("catchlight", fixed(1, "#ffffff"))],
    places: places(0, 0.35, undefined, 0.88),
  },
  {
    // The white of the eye: mostly light greys, which stay near the picked colour, so a black or amber one is shaded too.
    id: "whites", colours: START.eyeball, usual: true, base: 0.9, opacity: 1,
    steps: [step(0, 0.3, 1.1, -6), step(0.4, 0.62, 1.2, -6), step(0.72, 0.84, 1.15, -4), picked(0.9), step(1, 1.04, 0.9, 0, 0.12)],
    places: places(0, 0.4, 0.72, 1),
  },
  {
    // The pupil: near black as it is, with room above for a glow.
    id: "pupil", colours: START.pupil, usual: true, base: 0.3, opacity: 1,
    steps: [step(0, 0.4, 0.9, -8), picked(0.3), step(0.65, 1.2, 1.1, 4, 0.12, 1.5), step(1, 1.3, 0.8, 8, 0.4)],
    places: places(0, undefined, undefined, 1),
  },
  { id: "own", colours: START.clothes, each: true, ...HAIR },
  // Three for clothes. They share the own colour's base, so a drawing can go from one to another.
  {
    // Matte: the light spreads and never shines.
    id: "fabric", colours: START.clothes, each: true, base: 0.54, opacity: 1,
    steps: [step(0, 0.3, 1, -8), step(0.24, 0.64, 1.05, -5), picked(0.54), step(0.76, 1.05, 0.97, 2, 0.04), step(1, 1.09, 0.92, 4, 0.09)],
    places: places(0, 0.24, 0.39, 1),
  },
  {
    // Deep folds and a soft shine.
    id: "leather", colours: START.clothes, each: true, base: 0.54, opacity: 1,
    steps: [step(0, 0.16, 0.8, -10), step(0.24, 0.46, 1.08, -8), picked(0.54), step(0.76, 1.1, 1, 4, 0.05), step(0.88, 1.2, 0.85, 6, 0.18), named("shine", step(0.96, 1.3, 0.55, 8, 0.4)), step(1, 1.3, 0.55, 8, 0.4)],
    places: places(0, 0.24, 0.39, 0.88),
  },
  {
    // Near black to near white, the shine losing the metal's colour.
    id: "metal", colours: START.clothes, each: true, base: 0.54, opacity: 1,
    steps: [step(0, 0.1, 0.7, -6), step(0.24, 0.4, 0.85, -6), step(0.4, 0.7, 0.95, -3), picked(0.54), step(0.7, 1.15, 0.9, 3, 0.15), step(0.84, 1.25, 0.6, 5, 0.5), named("shine", step(0.94, 1.3, 0.25, 6, 0.85)), step(1, 1.3, 0.25, 6, 0.85)],
    places: places(0, 0.24, 0.4, 0.84),
  },
  {
    // Never coloured: eye whites and lashes, from near black to warm white.
    id: "plain", base: 0.84, opacity: 1,
    steps: [fixed(0, "#0f0d0f"), fixed(0.35, "#292426"), fixed(0.6, "#6b6361"), fixed(0.84, "#d6cfc9"), fixed(0.96, "#ede6e0"), fixed(1, "#faf7f2")],
    places: places(0, 0.35, 0.6, 1),
  },
  {
    // Ink on the skin (a tattoo): the skin's shading shows through.
    id: "ink", base: 0.2, opacity: 0.78, multiply: true,
    steps: [fixed(0, "#000000"), fixed(1, "#ffffff")],
    places: places(),
  },
  {
    // Blush, eye makeup: how much is painted is how strongly it covers, and it is blended with the skin. Soft shades, no shine.
    id: "makeup", colours: START.makeup, each: true, usual: true, base: 0.6, opacity: 1, blend: "skin-makeup",
    steps: [step(0, 0.35, 1, -6), step(0.28, 0.66, 1.04, -4), picked(0.6), step(0.84, 1.15, 0.88, 3, 0.15), step(1, 1.22, 0.8, 4, 0.25)],
    places: places(0, 0.28, 0.44, 0.84),
  },
  {
    // Satin lipstick (paired with a mouth's sculpted shading): rich shadows and a satin lower-lip highlight across every shade.
    id: "lipstick", colours: START.makeup, usual: true, base: 0.68, opacity: 0.96,
    steps: [step(0, 0.3, 0.95, -8), step(0.35, 0.64, 1.08, -5), picked(0.68), step(0.92, 1.18, 0.72, 4, 0.28, 1.35), step(1, 1.24, 0.65, 4, 0.34, 1.35)],
    places: places(0, 0.35, 0.52, 0.92),
  },
  // Clothes' shades with other colours to choose from.
  { id: "accessories", from: "own", colours: START.accessories, each: true, ...HAIR },
  { id: "headwear", from: "own", colours: START.headwear, each: true, ...HAIR },
];

/**
 * What a layer that keeps its pictures' own colours is shown as, in place of a material: no colour is looked up, only
 * these say how solid it is and how it is mixed with what is under it. Never among a kit's materials.
 */
export const KEPT: Material = { id: "keep", base: 0.2, opacity: 1, steps: [fixed(0, "#000000"), fixed(1, "#ffffff")], places: {} };
export const keptAs = (blend: Blend = "normal", opacity = 1): Material => (blend === "normal" && opacity === 1 ? KEPT : { ...KEPT, blend, opacity });
export const blendOf = (m: Material): Blend => m.blend ?? (m.multiply ? "multiply" : "normal");
export const isKept = (m: Material) => m.id === KEPT.id;

const num = (v: unknown, min: number, max: number, otherwise: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : otherwise);
const FIELDS = ["id", "name", "from", "colours", "follows", "each", "usual", "steps", "base", "opacity", "multiply", "blend", "places", "tune"];
const HEX = /^#[0-9a-f]{6}$/i;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Saved changes without what can't be read or changes nothing; nothing where none are left. */
function readChanges(v: unknown): Changes | undefined {
  if (!isObj(v)) return undefined;
  const read = PLACES.flatMap((place) => {
    const c = v[place];
    if (!isObj(c)) return [];
    const by = { value: num(c["value"], -1, 1, 0), saturation: num(c["saturation"], -1, 1, 0), temperature: num(c["temperature"], -1, 1, 0) };
    return by.value || by.saturation || by.temperature ? [[place, by] as const] : [];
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
/** Saved materials, made whole: what can't be read is left out, and every default that is missing is put back. */
export function readMaterials(v: unknown): Material[] {
  const read = (Array.isArray(v) ? (v as Partial<Material>[]) : []).flatMap((m): Material[] => {
    if (!m || typeof m !== "object" || typeof m.id !== "string" || !m.id || !Array.isArray(m.steps)) return [];
    const steps = (m.steps as (Partial<Shift> & { at?: unknown; name?: unknown; fixed?: unknown })[]).filter((s) => !!s && typeof s === "object" && typeof s.at === "number").map((s): Step => {
      const at = num(s.at, 0, 1, 0), name = typeof s.name === "string" && s.name ? { name: s.name } : {};
      if (typeof s.fixed === "string" && HEX.test(s.fixed)) return { at, ...name, fixed: s.fixed };
      return { at, ...name, light: num(s.light, 0, 4, 1), white: num(s.white, 0, 1, 0), chroma: num(s.chroma, 0, 4, 1), hue: num(s.hue, -180, 180, 0), limit: num(s.limit, 0, 10, LIMIT) };
    }).sort((a, b) => a.at - b.at);
    if (steps.length < 2) return [];
    const base = num(m.base, 0, 1, 0.5);
    const at = isObj(m.places) ? m.places as Record<string, unknown> : {};
    const own = Object.fromEntries(PLACES.flatMap((p) => (p !== "base" && typeof at[p] === "number" ? [[p, num(at[p], 0, 1, 0)] as const] : [])));
    const tune = readTune(m.tune);
    const more = Object.fromEntries(Object.entries(m).filter(([k]) => !FIELDS.includes(k)));
    return [{ ...more, id: m.id, ...(typeof m.name === "string" && m.name ? { name: m.name } : {}), ...(typeof m.from === "string" ? { from: m.from } : {}), ...rows(m), steps, base, opacity: num(m.opacity, 0, 1, 1), ...(m.multiply === true ? { multiply: true } : {}), ...(isBlend(m.blend) && m.blend !== "normal" ? { blend: m.blend } : {}), places: own, ...(tune ? { tune } : {}) }];
  });
  const found = read.filter((m, i) => read.findIndex((x) => x.id === m.id) === i);
  return [...DEFAULT_MATERIALS.map((d) => found.find((m) => m.id === d.id) ?? d), ...found.filter((m) => !DEFAULT_MATERIALS.some((d) => d.id === m.id))];
}

/** Grey shown as it is kept: the "ramp" of the plain grey view. */
export const GREY = build([[0, [0, 0, 0]], [1, [255, 255, 255]]]);

// bounded: a material's ramps go with it when it is changed, and are emptied at 300 (dragging in a colour picker makes one per colour passed)
const cache = new WeakMap<Material, Map<string, Uint8Array>>();
/** The ramp a material is shown through, in a colour (nothing: it takes none). `id`: its colour's, for what is tuned on that one only. Never change a material in place: a changed one is a new object. */
export function rampOf(material: Material, colour = "", id?: string): Uint8Array {
  const its = id !== undefined && material.tune?.colours?.[id] ? id : undefined;
  const key = its === undefined ? colour : `${colour} ${its}`;
  let known = cache.get(material);
  if (!known) cache.set(material, (known = new Map()));
  let r = known.get(key);
  if (!r) {
    const base = colour ? hexRgb(colour) : ([0, 0, 0] as Rgb);
    if (known.size >= 300) known.clear();
    const stops = material.steps.map((s): Stop => [s.at, isFixed(s) ? hexRgb(s.fixed) : shifted(base, s)]);
    known.set(key, (r = build(material.tune ? tuned(stops, material, its) : stops)));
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

/** The whole ramp as a CSS gradient, left = shadow. `--end`, where it is set: how far in from the sides black and white are. */
export function rampGradient(ramp: Uint8Array): string {
  const parts = [];
  for (let g = 0; g <= 255; g += 5) parts.push(`${rampCss(ramp, g)} calc(var(--end, 0px) + (100% - 2 * var(--end, 0px)) * ${(g / 255).toFixed(4)})`);
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
