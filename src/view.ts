import type { Crop } from "./paint/tone-map";

/** What a small picture shows: the point in its middle (0–1 of the drawing) and how far zoomed in. */
export type View = { x: number; y: number; z: number };
export const WHOLE: View = { x: 0.5, y: 0.5, z: 1 };
const MAX_ZOOM = 8;
export function clampView(v: View): View {
  const z = Math.min(MAX_ZOOM, Math.max(1, v.z)), half = 0.5 / z;
  return { z, x: Math.min(1 - half, Math.max(half, v.x)), y: Math.min(1 - half, Math.max(half, v.y)) };
}
export const cropOfView = (v: View): Crop => [v.x - 0.5 / v.z, v.y - 0.5 / v.z, 1 / v.z, 1 / v.z];
