/**
 * A tone's colour ramp: the painting is kept as grey (dark = shadow, light = highlight) and shown through a ramp
 * worked out from ONE picked colour, so any tone gets shadows and highlights that shift in hue like painted skin
 * instead of a flat tint. No screens or React in here: Pixel Forge can take this file as it is.
 */
export type Tone = { id: string; name: string; colour: string };

type Lab = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToLab([r8, g8, b8]: [number, number, number]): Lab {
  const r = toLinear(r8 / 255), g = toLinear(g8 / 255), b = toLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const out = (v: number) => Math.round(Math.min(1, Math.max(0, toGamma(v))) * 255);
  return [
    out(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    out(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    out(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Where on the grey scale (0–1) the picked colour itself sits; darker greys are its shadows, lighter its highlights. */
export const BASE_AT = 0.65;

/** The ramp's fixed points, as [where on the grey scale, lightness, how colourful, hue turn in degrees] of the picked colour. */
function stops([L, a, b]: Lab): [number, Lab][] {
  const C = Math.hypot(a, b), h = Math.atan2(b, a);
  const at = (l: number, c: number, turn: number): Lab => {
    const hue = h + (turn * Math.PI) / 180;
    return [l, c * Math.cos(hue), c * Math.sin(hue)];
  };
  const up = (f: number) => L + (1 - L) * f;
  return [
    [0, at(L * 0.3, C * 0.9, -25)],
    [0.35, at(L * 0.62, C * 1.15, -12)],
    [BASE_AT, [L, a, b]],
    [0.88, at(up(0.45), C * 0.8, 8)],
    [1, at(up(0.85), C * 0.35, 15)],
  ];
}

/** The ramp as 256 colours (RGBA bytes), grey 0 first: what the shader and the previews look colours up in. */
export function makeRamp(colour: string): Uint8Array {
  const pts = stops(rgbToLab(hexRgb(colour)));
  const out = new Uint8Array(256 * 4);
  let seg = 0;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    while (seg < pts.length - 2 && t > pts[seg + 1]![0]) seg++;
    const [t0, c0] = pts[seg]!, [t1, c1] = pts[seg + 1]!;
    const f = (t - t0) / (t1 - t0);
    const [r, g, b] = labToRgb([c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f]);
    out.set([r, g, b, 255], i * 4);
  }
  return out;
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
