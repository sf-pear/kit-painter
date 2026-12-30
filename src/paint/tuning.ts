/**
 * Changing a palette: what is tuned on its shades, for every colour or for one.
 * Each gives back a new palette; one tuned back to nothing is as if it never was. No screens or React in here.
 */
import { SLIDERS, readTune, valueRoom, type Change, type Changes, type Material } from "./ramp";

export type Slider = (typeof SLIDERS)[number];
/** Who a change is for: every colour (nothing), or one, by its id. */
export type Who = string | undefined;

const changesOf = (m: Material, who: Who): Changes | undefined => (who === undefined ? m.tune?.all : m.tune?.colours?.[who]);
/** What is changed on a shade for everyone, or for one colour on top of that. */
export const changeOf = (m: Material, who: Who, shade: string): Change => changesOf(m, who)?.[shade] ?? { value: 0, saturation: 0, temperature: 0 };
export const isTuned = (m: Material, who: Who): boolean => !!changesOf(m, who);

const withChanges = (m: Material, who: Who, to: Changes | undefined): Material => {
  const tune = readTune(who === undefined ? { ...m.tune, all: to } : { ...m.tune, colours: { ...m.tune?.colours, [who]: to } });
  const { tune: _was, ...rest } = m;
  return tune ? { ...rest, tune } : rest;
};
/** A slider set on a shade. Value stops where the shade would meet the one beside it. */
export function withChange(m: Material, who: Who, shade: string, slider: Slider, to: number): Material {
  if (!m.shades.some((s) => s.id === shade)) return m;
  const [min, max] = slider === "value" ? valueRoom(m, who, shade) : [-1, 1];
  return withChanges(m, who, { ...changesOf(m, who), [shade]: { ...changeOf(m, who, shade), [slider]: Math.min(max, Math.max(min, to)) } });
}
/** Everyone's changes taken back, or one colour made the same as the others again. */
export const untuned = (m: Material, who: Who): Material => (isTuned(m, who) ? withChanges(m, who, undefined) : m);
/** A colour's copy is tuned as it is. */
export const tunedAs = (m: Material, from: string, copy: string): Material => (isTuned(m, from) ? withChanges(m, copy, m.tune!.colours![from]) : m);
