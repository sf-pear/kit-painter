/**
 * Changing a material: what is tuned at its places, for every colour or for one, and the points of its ramp.
 * Each gives back a new material; one tuned back to nothing is as if it never was. No screens or React in here.
 */
import { SLIDERS, readTune, type Change, type Changes, type Material, type Place, type Step } from "./ramp";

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
export const addStep = (m: Material, index: number, step: Step): Material => ({ ...m, steps: [...m.steps.slice(0, index), step, ...m.steps.slice(index)] });
/** A point taken out. A place that sat on it stays where it is; two points are the least there can be. */
export const removeStep = (m: Material, index: number): Material => (m.steps[index] && m.steps.length > 2 ? { ...m, steps: m.steps.filter((_, i) => i !== index) } : m);
export const nameStep = (m: Material, index: number, name: string): Material => ({ ...m, steps: m.steps.map((s, i) => (i === index ? { ...s, name: name.trim() || undefined } : s)) });
