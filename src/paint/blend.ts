/** How a layer is mixed with what is under it. No React, no kit: Pixel Forge can take this file as it is. */
export const BLENDS = ["normal", "multiply", "overlay", "soft-light", "skin-ink", "skin-makeup"] as const;
export type Blend = (typeof BLENDS)[number];
export const isBlend = (v: unknown): v is Blend => BLENDS.includes(v as Blend);
export const isSkinBlend = (b: Blend): b is "skin-ink" | "skin-makeup" => b === "skin-ink" || b === "skin-makeup";

/** Perceived luminance of a 0–1 RGB skin tone. */
export const skinLuminance = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** How strong the two passes of a skin blend are: first multiplied, then laid over. */
export const skinPasses = (blend: "skin-ink" | "skin-makeup", skinLum: number): { multiply: number; over: number } =>
  blend === "skin-ink" ? { multiply: 0.8, over: 0.08 + 0.24 * (1 - skinLum) } : { multiply: 0.68, over: 0.14 + 0.28 * (1 - skinLum) };

/**
 * Hybrid multiply + dark-skin-aware source-over blend for one channel (0–1).
 * Exact closed-form equivalent of the two-pass formula (multiply a1, then source-over a2) so coloured tattoos
 * and soft makeup settle naturally on pale, tan and deep brown skin without vanishing or looking chalky.
 */
export function skinBlended(blend: "skin-ink" | "skin-makeup", under: number, top: number, alpha: number, skinLum: number): number {
  const { multiply, over } = skinPasses(blend, skinLum), a1 = multiply * alpha, a2 = over * alpha;
  const mul = under * (1 - a1 + a1 * top);
  return mul * (1 - a2) + top * a2;
}

/** One channel, 0–1: `under` what is there, `top` the layer. The same sums as Photoshop, the shader in tone-map.ts and the one for Godot. */
export function blended(blend: Blend, under: number, top: number): number {
  if (blend === "multiply") return under * top;
  if (blend === "overlay") return under <= 0.5 ? 2 * under * top : 1 - 2 * (1 - under) * (1 - top);
  if (blend === "soft-light") return top <= 0.5 ? 2 * under * top + under * under * (1 - 2 * top) : 2 * under * (1 - top) + Math.sqrt(under) * (2 * top - 1);
  return top;
}
