/**
 * Changing a material: what is tuned at its places, for every colour or for one, and the points of its ramp.
 * Each gives back a new material; one tuned back to nothing is as if it never was. No screens or React in here.
 */
import { SLIDERS, isFixed, placesOf, readTune, type Change, type Changes, type Material, type Place, type Shift, type Step } from "./ramp";

export type Slider = (typeof SLIDERS)[number];
/** Who a change is for: every colour (nothing), or one, by its id. */
export type Who = string | undefined;

const changesOf = (m: Material, who: Who): Changes | undefined => (who === undefined ? m.tune?.all : m.tune?.colours?.[who]);
/** What is changed at a place for everyone, or for one colour on top of that. */
export const changeOf = (m: Material, who: Who, place: Place): Change => changesOf(m, who)?.[place] ?? { value: 0, saturation: 0, temperature: 0 };
export const isTuned = (m: Material, who: Who): boolean => !!changesOf(m, who);

const withChanges = (m: Material, who: Who, to: Changes | undefined): Material => {
  const tune = readTune(who === undefined ? { ...m.tune, all: to } : { ...m.tune, colours: { ...m.tune?.colours, [who]: to } });
  const { tune: _was, ...rest } = m;
  return tune ? { ...rest, tune } : rest;
};
export const withChange = (m: Material, who: Who, place: Place, slider: Slider, to: number): Material =>
  withChanges(m, who, { ...changesOf(m, who), [place]: { ...changeOf(m, who, place), [slider]: to } });
/** Everyone's changes taken back, or one colour made the same as the others again. */
export const untuned = (m: Material, who: Who): Material => (isTuned(m, who) ? withChanges(m, who, undefined) : m);
/** A colour's copy is tuned as it is. */
export const tunedAs = (m: Material, from: string, copy: string): Material => (isTuned(m, from) ? withChanges(m, copy, m.tune!.colours![from]) : m);

const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** A point moved along the grey scale; the base or the place that sat on it goes with it. */
export function moveStep(m: Material, index: number, to: number): Material {
  const s = m.steps[index];
  if (!s) return m;
  // It stops short of its neighbours, so the order never changes.
  const at = within(to, index ? m.steps[index - 1]!.at + 0.01 : 0, index < m.steps.length - 1 ? m.steps[index + 1]!.at - 0.01 : 1);
  const on = (v: number) => (Math.abs(v - s.at) < 1e-6 ? at : v);
  return { ...m, base: on(m.base), steps: m.steps.map((x, i) => (i === index ? { ...x, at } : x)), places: Object.fromEntries(Object.entries(m.places).map(([p, v]) => [p, on(v)])) };
}
/** The point halfway (`t`) between two, if they are of one kind: both the picked colour changed. */
const between = (a: Step, b: Step, t: number): Step | undefined => {
  if (isFixed(a) || isFixed(b)) return undefined;
  const mixed = (k: keyof Shift) => a[k] + (b[k] - a[k]) * t;
  return { at: a.at + (b.at - a.at) * t, light: mixed("light"), white: mixed("white"), chroma: mixed("chroma"), hue: mixed("hue"), limit: mixed("limit") };
};
/** How near two places can be, and a place to the end of the scale where there are points beyond it. */
const GAP = 0.02;
/**
 * A place moved along the grey scale, for every colour: its own colour goes with it, and the points on both sides, up
 * to the next places, are spread over the room there is now. Places never cross.
 */
export function movePlace(m: Material, place: Place, to: number): Material {
  const places = placesOf(m), i = places.findIndex((p) => p.place === place);
  if (i < 0) return m;
  const was = places[i]!.at, on = (s: Step) => Math.abs(s.at - was) < 1e-6;
  const left = places[i - 1]?.at ?? 0, right = places[i + 1]?.at ?? 1;
  const at = within(to, i || m.steps.some((s) => s.at < was - 1e-6) ? left + GAP : 0, places[i + 1] || m.steps.some((s) => s.at > was + 1e-6) ? right - GAP : 1);
  // A place between two points gets one of its own, so that its colour is what moves.
  const next = m.steps.findIndex((s) => s.at > was + 1e-6), a = m.steps[next - 1], b = m.steps[next];
  const own = !m.steps.some(on) && a && b ? between(a, b, (was - a.at) / (b.at - a.at)) : undefined;
  const steps = (own ? [...m.steps.slice(0, next), own, ...m.steps.slice(next)] : m.steps).map((s) => {
    if (on(s)) return { ...s, at };
    if (s.at > left && s.at < was) return { ...s, at: left + ((s.at - left) * (at - left)) / (was - left) };
    if (s.at < right && s.at > was) return { ...s, at: right - ((right - s.at) * (right - at)) / (right - was) };
    return s;
  });
  return { ...m, steps, ...(place === "base" ? { base: at } : { places: { ...m.places, [place]: at } }) };
}
export const addStep = (m: Material, index: number, step: Step): Material => ({ ...m, steps: [...m.steps.slice(0, index), step, ...m.steps.slice(index)] });
/** A point taken out. A place that sat on it stays where it is; two points are the least there can be. */
export const removeStep = (m: Material, index: number): Material => (m.steps[index] && m.steps.length > 2 ? { ...m, steps: m.steps.filter((_, i) => i !== index) } : m);
export const nameStep = (m: Material, index: number, name: string): Material => ({ ...m, steps: m.steps.map((s, i) => (i === index ? { ...s, name: name.trim() || undefined } : s)) });
