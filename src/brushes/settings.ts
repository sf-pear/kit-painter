/**
 * What a MyPaint brush (a `.myb` file's text) does at a size and a pressure, worked out from its own settings the way
 * the engine does. So the size picked is the width painted, and the circle round the pointer is that width.
 */
type Setting = { base_value: number; inputs: Record<string, [number, number][]> };
type Settings = Record<string, Setting | undefined>;

const read = new Map<string, Settings>();
function settingsOf(text: string): Settings {
  let s = read.get(text);
  if (!s) {
    s = (JSON.parse(text) as { settings: Settings }).settings;
    if (read.size > 200) read.clear();
    read.set(text, s);
  }
  return s;
}

/** A curve's height at `x`: straight between its points, flat past the ends. */
function curve(points: readonly [number, number][], x: number): number {
  let [x0, y0] = points[0]!;
  if (x <= x0) return y0;
  for (const [x1, y1] of points) {
    if (x <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    x0 = x1; y0 = y1;
  }
  return y0;
}
/** A setting while the pen presses this hard. A brush's `custom` input is pressure, smoothed. */
function value(s: Settings, name: string, pressure: number, otherwise = 0): number {
  const one = s[name];
  if (!one) return otherwise;
  const { pressure: byPressure, custom } = one.inputs;
  return one.base_value + (byPressure ? curve(byPressure, pressure) : 0) + (custom ? curve(custom, value(s, "custom_input", pressure)) : 0);
}
const between = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** How far scattered dabs are counted, in standard deviations: past it only a stray speck lands. */
const SCATTER = 2.5;
/** The least alpha that counts as painted. */
const SEEN = 8.5 / 255;

/** How big the dabs are, and how far they scatter, for a brush whose plain radius is 1. */
const dabOf = (s: Settings, pressure: number) => ({
  radius: Math.exp(value(s, "radius_logarithmic", pressure) - (s["radius_logarithmic"]?.base_value ?? 0)),
  scatter: Math.max(0, value(s, "offset_by_random", pressure)) * SCATTER,
});

/** The size to give the engine for strokes `width` wide at this pressure (rim to rim; a soft edge fades inside it). */
export function engineSize(text: string, width: number, pressure: number): number {
  const { radius, scatter } = dabOf(settingsOf(text), pressure);
  // A brush from a file can answer to pressure in any way: never to nothing, or beyond the canvas.
  return width / between(radius + scatter, 0.02, 100);
}
/** How wide a brush was made to paint, in picture pixels, within what Size goes to. `wide`: its measured width for each pixel of the engine's size. */
export const madeWidth = (text: string, wide: number): number => Math.round(between(2 * Math.exp(settingsOf(text)["radius_logarithmic"]?.base_value ?? 2) * wide, 3, 300));
/** How much wider a brush paints at this pressure than another does at that one. */
export function widerBy(text: string, pressure: number, than: string, at: number): number {
  const by = strokeWidth(text, 24, pressure) / strokeWidth(than, 24, at);
  return Number.isFinite(by) ? between(by, 0.05, 4) : 1;
}
/** What a brush needs there to show anything: paint to rub out or paint over, or paint to drag along. Most need nothing. */
export function needsPaint(text: string): "under" | "beside" | undefined {
  const s = settingsOf(text), much = (name: string) => value(s, name, 0.7) > 0.7;
  return much("eraser") || much("lock_alpha") ? "under" : much("smudge") ? "beside" : undefined;
}

/** How wide one stroke is where paint can be seen, for a size given to the engine. */
export function strokeWidth(text: string, size: number, pressure: number): number {
  const s = settingsOf(text), plain = Math.max(0.1, size / 2), dab = dabOf(s, pressure);
  let radius = Math.max(0.2, dab.radius * plain);
  let hardness = between(value(s, "hardness", pressure, 1), 0, 1);
  const spacing = value(s, "dabs_per_actual_radius", pressure) / radius + value(s, "dabs_per_basic_radius", pressure) / plain;
  // The engine's edge smoothing: a fade of at least so many pixels, round the same middle.
  const smooth = value(s, "anti_aliasing", pressure);
  if (radius * (1 - hardness) < smooth) {
    const middle = radius * (1 + hardness) / 2;
    hardness = (middle - smooth / 2) / (middle + smooth / 2);
    radius = smooth / (1 - hardness);
  }
  // A dab about a pixel wide is kept big and firm enough to be seen.
  if (hardness <= 0 || radius < 1) { radius = 1; hardness = 0.5; }
  else if (radius < 1.5) hardness = Math.max(0.5, hardness);
  if (dab.scatter) return 2 * (radius + dab.scatter * plain);

  let opaque = between(value(s, "opaque", pressure, 1) * value(s, "opaque_multiply", pressure, 1), 0, 1);
  const even = value(s, "opaque_linearize", pressure);
  if (even) {
    const overlap = Math.max(1, 2 * (value(s, "dabs_per_actual_radius", pressure) + value(s, "dabs_per_basic_radius", pressure)));
    opaque = 1 - (1 - opaque) ** (1 / (1 + even * (overlap - 1)));
  }
  /** One dab's alpha, `far` from its middle (squared, 1 at the rim). */
  const alpha = (far: number) => opaque * (far >= 1 ? 0 : hardness >= 1 ? 1 : far <= hardness ? 1 + far * (1 - 1 / hardness) : (hardness / (1 - hardness)) * (1 - far));
  /** Whether a line this far from the stroke's middle is seen, once all the dabs that reach it are laid down. */
  const seen = (y: number) => {
    const half = Math.sqrt(1 - y * y), steps = 24;
    let clear = 0;
    for (let i = 0; i < steps; i++) clear += Math.log(1 - Math.min(0.9999, alpha(y * y + (((i + 0.5) / steps) * half) ** 2)));
    return 1 - Math.exp((clear / steps) * half * radius * 2 * spacing) >= SEEN;
  };
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) { const y = (low + high) / 2; if (seen(y)) low = y; else high = y; }
  return 2 * radius * low;
}

/** Soft edge 0–1 to the engine's hardness: never quite 0, which paints nothing. */
const LEAST = 0.06;
const hardnessOf = (soft: number) => 1 - between(soft, 0, 1) * (1 - LEAST);
/** The Soft edge a brush was made with. */
export const softOf = (text: string): number => Math.round(((1 - (settingsOf(text)["hardness"]?.base_value ?? 1)) / (1 - LEAST)) * 100) / 100;

const softened = new Map<string, string>();
/** The brush with another Soft edge. How its hardness answers to pressure stays; at its own softness it is the file as made. */
export function withSoftness(text: string, soft: number): string {
  if (Math.abs(soft - softOf(text)) < 0.005) return text;
  const base = Number(hardnessOf(soft).toFixed(3)), key = `${base}:${text}`;
  let out = softened.get(key);
  if (!out) {
    const brush = JSON.parse(text) as { settings: Settings };
    const inputs = Object.fromEntries(Object.entries(brush.settings["hardness"]?.inputs ?? {}).map(([by, points]) => [by, points.map(([x, y]): [number, number] => [x, Math.max(y, LEAST - base)])]));
    brush.settings["hardness"] = { base_value: base, inputs };
    out = JSON.stringify(brush);
    if (softened.size > 200) softened.clear();
    softened.set(key, out);
  }
  return out;
}
