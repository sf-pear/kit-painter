/**
 * Colour ramps: a layer is kept as grey (dark = shadow, light = highlight) and shown through a ramp worked out from
 * ONE picked colour, so any skin, hair or eye colour gets painted-looking shadows and highlights instead of a flat
 * tint. What a layer's grey means is its **material**; where each step sits on the grey scale follows the
 * character-builder prototype (so its layers read right); the colours of skin and hair shadows are worked out in
 * OKLab, drifting toward red and plum as they darken instead of only getting darker.
 * No screens or React in here: Pixel Forge can take this file as it is.
 */
export type Tone = { id: string; name: string; colour: string };
/** The colours a character is shown in. */
export type Colours = { skin: string; hair: string; eyes: string; /** The eyebrows' own colour; absent: the hair's. */ brows?: string | undefined };

export type Material = "skin" | "shadow" | "lips" | "hair" | "eyes" | "plain" | "ink" | "own" | "brows";
type MaterialInfo = {
  /** Where on the grey scale (0–1) the picked colour itself sits: the grey to start painting with. */
  base: number;
  /** How see-through the whole layer is shown. */
  opacity: number;
  /** Darkens what is under it (ink on skin) instead of covering it. */
  multiply?: true;
};
export const MATERIALS: Record<Material, MaterialInfo> = {
  skin: { base: 0.86, opacity: 1 },
  /** Shadows and lines laid over skin (a nose): its lightest grey is still a soft shadow, so it never leaves a seam. */
  shadow: { base: 0.84, opacity: 0.88 },
  /** A lip colour worked out from the skin's. */
  lips: { base: 0.68, opacity: 0.94 },
  hair: { base: 0.54, opacity: 1 },
  /** The iris: the eye colour, its lightest grey a white catchlight. */
  eyes: { base: 0.62, opacity: 0.92 },
  /** Never coloured: eye whites and lashes, from near black to warm white. */
  plain: { base: 0.84, opacity: 1 },
  /** Ink on the skin (a tattoo): the skin's shading shows through. */
  ink: { base: 0.2, opacity: 0.78, multiply: true },
  /** A colour of the layer's own (an earring, a hat), the same whatever the skin or hair: shaded like hair. */
  own: { base: 0.54, opacity: 1 },
  /** Eyebrows: shaded like hair, in their own colour (the hair's until one is picked). */
  brows: { base: 0.54, opacity: 1 },
};

type Rgb = [number, number, number];
type Stop = [at: number, colour: Rgb];

export function hexRgb(hex: string): Rgb {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [byte(a[0] + (b[0] - a[0]) * t), byte(a[1] + (b[1] - a[1]) * t), byte(a[2] + (b[2] - a[2]) * t)];
const mul = (a: Rgb, f: number, add = 0): Rgb => [byte(a[0] * f + add), byte(a[1] * f + add), byte(a[2] * f + add)];

function rgbHsl([r8, g8, b8]: Rgb): Rgb {
  const r = r8 / 255, g = g8 / 255, b = b8 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslRgb(h0: number, s0: number, l0: number): Rgb {
  const h = ((h0 % 1) + 1) % 1, s = Math.min(1, Math.max(0, s0)), l = Math.min(1, Math.max(0, l0));
  if (s === 0) return [byte(l * 255), byte(l * 255), byte(l * 255)];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const part = (t0: number) => {
    const t = t0 < 0 ? t0 + 1 : t0 > 1 ? t0 - 1 : t0;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [byte(part(h + 1 / 3) * 255), byte(part(h) * 255), byte(part(h - 1 / 3) * 255)];
}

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
/**
 * A darker step of a colour: `light` of its lightness, a little richer than plain darkening would leave it
 * (`rich`), its hue turned by `turn` degrees (shadows drift toward red and plum, as painted skin does).
 */
function darker(base: Rgb, light: number, rich: number, turn: number): Rgb {
  const [L, a, b] = rgbLab(base);
  const C = Math.hypot(a, b) * light * rich, h = Math.atan2(b, a) + (turn * Math.PI) / 180;
  return labRgb([L * light, C * Math.cos(h), C * Math.sin(h)]);
}
/** A lighter step: `up` of the way to white, `rich` of its colourfulness, hue turned toward warm light. */
function lighter(base: Rgb, up: number, rich: number, turn: number): Rgb {
  const [L, a, b] = rgbLab(base);
  const C = Math.hypot(a, b) * rich, h = Math.atan2(b, a) + (turn * Math.PI) / 180;
  return labRgb([L + (1 - L) * up, C * Math.cos(h), C * Math.sin(h)]);
}

/**
 * A step lit harder, in the colour's own hue: lightness up by `k` and `up` of the way to white, and its
 * colourfulness up with it (at most `cap` times), then `rich` of that. Unlike mixing in white, a highlight made
 * this way stays the colour it is on: dark, red or purple hair doesn't go chalky, dark skin doesn't go ashy.
 */
function lit(base: Rgb, k: number, up: number, rich: number, turn: number, cap = 1.3): Rgb {
  const [L, a, b] = rgbLab(base);
  const L2 = Math.min(0.97, L * k + (1 - L) * up);
  const C = Math.hypot(a, b) * Math.min(cap, L > 0 ? L2 / L : 1) * rich, h = Math.atan2(b, a) + (turn * Math.PI) / 180;
  return labRgb([L2, C * Math.cos(h), C * Math.sin(h)]);
}

// Where each ramp's steps sit on the grey scale is fixed: it is what the grey in a drawing means.
function skinRamp(base: Rgb): Stop[] {
  const hi = lit(base, 1.06, 0.16, 0.9, 8);
  return [
    [0, darker(base, 0.2, 0.9, -28)],
    [0.32, darker(base, 0.35, 1.1, -22)],
    [0.55, darker(base, 0.58, 1.2, -14)],
    [0.7, darker(base, 0.79, 1.18, -8)],
    [0.79, darker(base, 0.9, 1.1, -4)],
    [0.86, base],
    [0.94, hi],
    [1, hi],
  ];
}
function shadowRamp(base: Rgb): Stop[] {
  const soft = darker(base, 0.84, 1.14, -6);
  return [[0, darker(base, 0.35, 1.1, -22)], [0.42, darker(base, 0.65, 1.2, -12)], [0.84, soft], [1, soft]];
}
function lipRamp(skin: Rgb): Stop[] {
  const [h] = rgbHsl(skin);
  let lip: Rgb;
  if (h < 0.14 || h > 0.92) {
    // Warm skin: a rosier, slightly darker lip.
    const lum = 0.299 * skin[0] + 0.587 * skin[1] + 0.114 * skin[2];
    lip = mul(mix(skin, [byte(lum * 0.96), byte(lum * 0.48), byte(lum * 0.48)], 0.28), 0.88);
  } else {
    lip = mix(mul(skin, 0.76), [46, 36, 56], 0.14);
  }
  const gloss = mix(lip, mul(skin, 1.12), 0.35);
  return [[0, mul(lip, 0.3)], [0.35, mul(lip, 0.64)], [0.68, lip], [0.92, gloss], [1, gloss]];
}
function hairRamp(base: Rgb): Stop[] {
  const spec = lit(base, 1.3, 0.3, 0.75, 10, 1.25);
  return [
    [0, darker(base, 0.24, 0.9, -16)],
    [0.24, darker(base, 0.56, 1.1, -8)],
    [0.54, base],
    [0.76, lit(base, 1.15, 0.1, 1, 6, 1.5)],
    [0.94, spec],
    [1, spec],
  ];
}
function irisRamp(base: Rgb): Stop[] {
  const [h, s, l] = rgbHsl(base);
  const dark = hslRgb(h - 0.02, Math.min(1, s * 1.1), Math.max(0.06, l * 0.28));
  return [[0, dark], [0.35, dark], [0.62, base], [0.88, hslRgb(h + 0.02, s * 0.95, Math.min(0.95, l + (1 - l) * 0.45))], [1, [255, 255, 255]]];
}
const PLAIN: Stop[] = [[0, [15, 13, 15]], [0.35, [41, 36, 38]], [0.6, [107, 99, 97]], [0.84, [214, 207, 201]], [0.96, [237, 230, 224]], [1, [250, 247, 242]]];

/**
 * The shades offered as swatches for each material, dark to light (0–1 on the grey scale): the ramp's own steps,
 * where its colours are decided, and a few between them. A named one is a step with a job (the line, the base).
 */
export type ShadeName = "line" | "deepShadow" | "shadow" | "softShadow" | "base" | "light" | "highlight" | "shine" | "darkest" | "gloss" | "catchlight" | "white";
export type Shade = { at: number; name?: ShadeName };
const HAIR_SHADES: readonly Shade[] = [{ at: 0.04, name: "darkest" }, { at: 0.24, name: "shadow" }, { at: 0.39 }, { at: 0.54, name: "base" }, { at: 0.65 }, { at: 0.76, name: "light" }, { at: 0.85 }, { at: 0.94, name: "shine" }];
export const SHADES: Record<Material, readonly Shade[]> = {
  skin: [{ at: 0.32, name: "line" }, { at: 0.44 }, { at: 0.55, name: "deepShadow" }, { at: 0.63 }, { at: 0.7, name: "shadow" }, { at: 0.79, name: "softShadow" }, { at: 0.86, name: "base" }, { at: 0.9 }, { at: 0.94, name: "highlight" }],
  shadow: [{ at: 0.04, name: "line" }, { at: 0.21 }, { at: 0.42, name: "shadow" }, { at: 0.56 }, { at: 0.7 }, { at: 0.84, name: "softShadow" }],
  lips: [{ at: 0.08, name: "line" }, { at: 0.35, name: "shadow" }, { at: 0.52 }, { at: 0.68, name: "base" }, { at: 0.8 }, { at: 0.92, name: "gloss" }],
  hair: HAIR_SHADES,
  brows: HAIR_SHADES,
  own: HAIR_SHADES,
  eyes: [{ at: 0.2, name: "darkest" }, { at: 0.48 }, { at: 0.62, name: "base" }, { at: 0.75 }, { at: 0.88, name: "light" }, { at: 1, name: "catchlight" }],
  plain: [{ at: 0.02, name: "line" }, { at: 0.35, name: "shadow" }, { at: 0.6 }, { at: 0.72 }, { at: 0.84, name: "base" }, { at: 0.96, name: "light" }, { at: 1, name: "white" }],
  ink: [{ at: 0.05, name: "darkest" }, { at: 0.2, name: "base" }, { at: 0.4 }, { at: 0.6 }, { at: 0.8, name: "light" }],
};

/** Grey shown as it is kept: the "ramp" of ink, and of the plain grey view. */
export const GREY = build([[0, [0, 0, 0]], [1, [255, 255, 255]]]);

// bounded: emptied once it holds 300 ramps (dragging in a colour picker makes one per colour passed)
const cache = new Map<string, Uint8Array>();
/** The ramp a material is shown through, for a character's colours. */
export const OWN_COLOUR = "#b9a063";
export function rampOf(material: Material, c: Colours, own?: string): Uint8Array {
  if (material === "ink") return GREY;
  const colour = material === "own" ? own ?? OWN_COLOUR : material === "brows" ? c.brows ?? c.hair : material === "hair" ? c.hair : material === "eyes" ? c.eyes : material === "plain" ? "" : c.skin;
  const key = `${material}:${colour}`;
  let r = cache.get(key);
  if (!r) {
    const base = colour ? hexRgb(colour) : ([0, 0, 0] as Rgb);
    const stops = material === "skin" ? skinRamp(base) : material === "shadow" ? shadowRamp(base) : material === "lips" ? lipRamp(base)
      : material === "hair" || material === "own" || material === "brows" ? hairRamp(base) : material === "eyes" ? irisRamp(base) : PLAIN;
    if (cache.size >= 300) cache.clear();
    cache.set(key, (r = build(stops)));
  }
  return r;
}

/** One colour of a ramp, as CSS. */
export function rampCss(ramp: Uint8Array, grey: number): string {
  const i = Math.min(255, Math.max(0, Math.round(grey))) * 4;
  return `rgb(${ramp[i]},${ramp[i + 1]},${ramp[i + 2]})`;
}

/** The whole ramp as a CSS gradient, left = shadow. */
export function rampGradient(ramp: Uint8Array): string {
  const parts = [];
  for (let g = 0; g <= 255; g += 15) parts.push(`${rampCss(ramp, g)} ${((g / 255) * 100).toFixed(1)}%`);
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
