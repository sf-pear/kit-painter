/**
 * A material's six basic sliders, worked out from its steps and written back to them: nothing extra is kept, so
 * the sliders and the steps are two ways to edit the same numbers. A slider shows the average of its steps and
 * moves them together, each in proportion, so the way a shadow deepens and drifts step by step stays its own.
 * No screens or React in here.
 */
import { isFixed, type Material, type Shift, type Step } from "./ramp";

export const SLIDERS = ["shadowLight", "shadowChroma", "shadowHue", "highlightLight", "highlightChroma", "highlightHue"] as const;
export type Slider = (typeof SLIDERS)[number];
type Relative = { at: number } & Shift;

/** The steps a slider moves: those darker (or lighter) on the grey scale than the base, but for fixed colours. */
const isIts = (m: Material, slider: Slider) => (s: Step): s is Relative => !isFixed(s) && (slider.startsWith("shadow") ? s.at < m.base - 1e-6 : s.at > m.base + 1e-6);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** How much lighter than the source a highlight is, both ways of lightening together. */
const lift = (s: Shift) => s.light - 1 + s.white;
const read: Record<Slider, (s: Shift) => number> = {
  shadowLight: (s) => s.light, shadowChroma: (s) => s.chroma, shadowHue: (s) => s.hue,
  highlightLight: (s) => 1 + lift(s), highlightChroma: (s) => s.chroma, highlightHue: (s) => s.hue,
};

/** What a slider shows: 1 is the source's own lightness or chroma; hue in degrees. Nothing: it has no step to move. */
export function sliderValue(m: Material, slider: Slider): number | undefined {
  const its = m.steps.filter(isIts(m, slider));
  return its.length ? mean(its.map(read[slider])) : undefined;
}
export function sliderRange(m: Material, slider: Slider): [min: number, max: number] {
  if (slider === "shadowLight") return [0.05, 0.98];
  if (slider.endsWith("Hue")) return [-60, 60];
  if (slider.endsWith("Chroma")) return [0, 2];
  // Lifted toward white, a highlight can't be made darker than its source; one that isn't (the edge of a shadow), can.
  return [m.steps.filter(isIts(m, slider)).some((s) => s.white > 0.01) ? 1 : 0.5, 2];
}

const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The material with a slider at a value. */
export function withSlider(m: Material, slider: Slider, to: number): Material {
  const mine = isIts(m, slider), its = m.steps.filter(mine);
  if (!its.length) return m;
  const change = (f: (s: Relative) => Partial<Shift>): Material => ({ ...m, steps: m.steps.map((s) => (mine(s) ? { ...s, ...f(s) } : s)) });

  if (slider === "shadowLight") {
    // A power keeps every step between black and the source, in order, and going back undoes it exactly.
    const from = its.map((s) => within(s.light, 1e-9, 0.99999));
    let lo = 1e-6, hi = 1e6;
    for (let i = 0; i < 60; i++) {
      const p = Math.sqrt(lo * hi);
      if (mean(from.map((v) => v ** p)) > to) lo = p; else hi = p;
    }
    return change((s) => ({ light: within(s.light, 1e-9, 0.99999) ** Math.sqrt(lo * hi) }));
  }
  if (slider.endsWith("Chroma")) {
    const was = mean(its.map((s) => s.chroma));
    // Never quite nothing, so the steps' own differences come back when the slider does.
    const k = Math.max(0.002, to) / was;
    return change((s) => ({ chroma: was > 1e-6 ? within(s.chroma * k, 0, 4) : to }));
  }
  if (slider === "highlightLight") {
    const was = mean(its.map(lift)), by = Math.abs(to - 1) < 0.0005 ? 0.0005 * (Math.sign(was) || 1) : to - 1;
    if (Math.abs(was) < 1e-6) return change((s) => ({ light: within(s.light + by, 0, 4) }));
    return change((s) => ({ light: within(1 + ((s.light - 1) * by) / was, 0, 4), white: within((s.white * by) / was, 0, 1) }));
  }
  const was = mean(its.map((s) => s.hue)), spread = mean(its.map((s) => Math.abs(s.hue)));
  // No turn yet: it grows with the distance from the base, as a shadow's does.
  if (spread < 1e-6) {
    const far = mean(its.map((s) => Math.abs(s.at - m.base)));
    return change((s) => ({ hue: within((to * Math.abs(s.at - m.base)) / far, -180, 180) }));
  }
  // Turned both ways: they move together instead of one side growing out of hand.
  if (Math.abs(was) < 0.3 * spread) return change((s) => ({ hue: within(s.hue + to - was, -180, 180) }));
  const k = (Math.abs(to) < 0.01 ? 0.01 * Math.sign(was) : to) / was;
  return change((s) => ({ hue: within(s.hue * k, -180, 180) }));
}

/** A step moved along the grey scale; the base and the swatch that sat on it go with it. */
export function moveStep(m: Material, index: number, to: number): Material {
  const s = m.steps[index];
  if (!s) return m;
  // It stops short of its neighbours, so the order never changes.
  const at = within(to, index ? m.steps[index - 1]!.at + 0.01 : 0, index < m.steps.length - 1 ? m.steps[index + 1]!.at - 0.01 : 1);
  const on = (v: number) => (Math.abs(v - s.at) < 1e-6 ? at : v);
  return { ...m, base: on(m.base), steps: m.steps.map((x, i) => (i === index ? { ...x, at } : x)), shades: m.shades.map((x) => ({ ...x, at: on(x.at) })).sort((a, b) => a.at - b.at) };
}
export function addStep(m: Material, index: number, step: Step): Material {
  const shades = m.shades.some((s) => Math.abs(s.at - step.at) < 0.02) ? m.shades : [...m.shades, { at: step.at }].sort((a, b) => a.at - b.at);
  return { ...m, steps: [...m.steps.slice(0, index), step, ...m.steps.slice(index)], shades };
}
export function removeStep(m: Material, index: number): Material {
  const s = m.steps[index];
  if (!s || m.steps.length < 3) return m;
  const shades = m.shades.filter((x) => x.name || Math.abs(x.at - s.at) > 1e-6);
  return { ...m, steps: m.steps.filter((_, i) => i !== index), shades: shades.length ? shades : m.shades };
}
