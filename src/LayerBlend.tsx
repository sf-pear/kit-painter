import type { Doc, Layer } from "./kit";
import { BlendFields } from "./BlendFields";
import type { ChangeKit } from "./stepping";
import { COPY } from "./copy";

/** How a layer that keeps its colours sits on what is under it. */
export function LayerBlend({ layer, change }: { layer: Layer; change: ChangeKit }) {
  const edit = (to: Pick<Layer, "blend" | "opacity">) => (d: Doc): Doc => ({ ...d, parts: d.parts.map((p) => (p.layers.some((l) => l.id === layer.id) ? { ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, ...to } : l)) } : p)) });
  return <BlendFields blend={layer.blend ?? "normal"} opacity={layer.opacity ?? 1} set={(to) => {
    if ("opacity" in to) change(edit({ opacity: to.opacity < 1 ? to.opacity : undefined }), COPY.stepIn(layer.name, COPY.opacity), `blend:${layer.id}:opacity`);
    else change(edit({ blend: to.blend === "normal" ? undefined : to.blend }), COPY.stepIn(layer.name, COPY.stepBlend(COPY.blends[to.blend])));
  }} />;
}
