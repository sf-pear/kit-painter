/** How a layer is mixed with what is under it. No React, no kit: Pixel Forge can take this file as it is. */
export const BLENDS = ["normal", "multiply", "overlay", "soft-light"] as const;
export type Blend = (typeof BLENDS)[number];
export const isBlend = (v: unknown): v is Blend => BLENDS.includes(v as Blend);

/** One channel, 0–1: `under` what is there, `top` the layer. The same sums as Photoshop, the shader in tone-map.ts and the one for Godot. */
export function blended(blend: Blend, under: number, top: number): number {
  if (blend === "multiply") return under * top;
  if (blend === "overlay") return under <= 0.5 ? 2 * under * top : 1 - 2 * (1 - under) * (1 - top);
  if (blend === "soft-light") return top <= 0.5 ? 2 * under * top + under * under * (1 - 2 * top) : 2 * under * (1 - top) + Math.sqrt(under) * (2 * top - 1);
  return top;
}
