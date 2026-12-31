/**
 * Changing a palette: what is tuned on its shades, for every colour or for one.
 * Each gives back a new palette; one tuned back to nothing is as if it never was. No screens or React in here.
 */
import { SLIDERS, rampMaterial, readTune, valueAt, valueRoom, type Change, type Changes, type Material } from "./ramp";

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
/** A slider set on a shade for one colour (or all), and moved as much for the colours linked with it. */
export function withSlider(m: Material, who: Who, shade: string, slider: Slider, to: number, linked: readonly string[] = []): Material {
  // Stopped here first: a colour held by its neighbour doesn't push the linked ones on.
  const [min, max] = slider === "value" ? valueRoom(rampMaterial(m, who), who, shade) : [-1, 1];
  const by = Math.min(max, Math.max(min, to)) - changeOf(m, who, shade)[slider];
  return [who, ...linked].reduce((out: Material, id) => {
    const { tune } = withChange(rampMaterial(out, id), id, shade, slider, changeOf(out, id, shade)[slider] + by), { tune: _was, ...rest } = out;
    return tune ? { ...rest, tune } : rest;
  }, m);
}
/** A shade dragged to a place on the strip: toward white is lighter, toward black darker. Its grey stays what it was. */
export const withShadeAt = (m: Material, who: Who, shade: string, at: number, linked?: readonly string[]): Material =>
  withSlider(m, who, shade, "value", valueAt(rampMaterial(m, who), who, shade, at), linked);
/** Whether a colour's shades are tuned, or on other greys than the palette's. */
export const isReshaded = (m: Material, id: string): boolean =>
  isTuned(m, id) || !!m.colours?.find((c) => c.id === id)?.ramp?.shades.some((s) => m.shades.some((x) => x.id === s.id && x.at !== s.at));
/** A colour's shades as the palette has them: not tuned, on the palette's greys. One only it has goes evenly between its neighbours. */
export function reshaded(m: Material, id: string): Material {
  const greys = new Map(m.shades.map((s) => [s.id, s.at]));
  return { ...untuned(m, id), colours: m.colours?.map((c) => {
    if (c.id !== id || !c.ramp) return c;
    const its = c.ramp.shades, known = its.map((s) => greys.get(s.id));
    return { ...c, ramp: { ...c.ramp, shades: its.map((s, i) => {
      if (known[i] !== undefined) return { ...s, at: known[i]! };
      let a = i, b = i;
      while (a >= 0 && known[a] === undefined) a--;
      while (b < its.length && known[b] === undefined) b++;
      const low = known[a] ?? 0, high = known[b] ?? 1;
      return { ...s, at: low + ((high - low) * (i - a)) / (b - a) };
    }) } };
  }) };
}
/** Everyone's changes taken back, or one colour made the same as the others again. */
export const untuned = (m: Material, who: Who): Material => (isTuned(m, who) ? withChanges(m, who, undefined) : m);
/** A colour's copy is tuned as it is. */
export const tunedAs = (m: Material, from: string, copy: string): Material => (isTuned(m, from) ? withChanges(m, copy, m.tune!.colours![from]) : m);
