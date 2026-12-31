import type { Painting } from "./paint/painting";
import { blendOf } from "./paint/ramp";
import { isSkinBlend, skinPasses } from "./paint/blend";
import { isOff, wornOf, type Doc } from "./kit";
import { drawnLayers, fadedFor, fileNames, flat, placed, skinLumOf, stacked } from "./bake";
import { psd, type PsdGroup, type PsdLayer } from "./psd";
import { download } from "./download";

/** The box round every pixel that shows at all, or nothing where none does. */
function boxOf({ width: w, height: h, data: d }: ImageData): PsdLayer["box"] | undefined {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!d[i]) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    y1 = y;
  }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * The kit's layers as a PSD has them, in the character's colours: a group per part (per layer, where a part has several),
 * a layer per option, what isn't worn hidden. Every one is placed for the character as it is now, the hidden ones too:
 * lashes that aren't worn fit the eye shape that is. A skin blend is two passes, so it is two layers.
 * What is mixed with what is under it is cut to that: the app shows nothing where there is nothing, a PSD would.
 */
export function psdGroups(doc: Doc, painting: Painting): PsdGroup[] {
  const used = new Set<string>(), c = doc.character;
  // Programs that read a PSD part by part need every name once.
  const once = (name: string) => { let one = name; for (let n = 2; used.has(one); n++) one = `${name} (${n})`; used.add(one); return one; };
  const groups: PsdGroup[] = [];
  /** How solid the character is so far, 0–1 for each pixel. */
  const solid = new Float32Array(painting.w * painting.h);
  for (const { part, layer } of stacked(doc)) {
    const m = fadedFor(doc, part, layer, c), blend = blendOf(m), many = drawnLayers(part).length > 1, worn = isOff(c, layer) ? [] : wornOf(c, part);
    const label = many ? `${part.name} ${layer.name}` : part.name;
    const layers = part.options.flatMap((o): PsdLayer[] => {
      const pixels = placed(doc, painting, c, part, layer, o, false), on = worn.includes(o);
      if (!pixels) return [];
      const d = pixels.data;
      if (blend !== "normal") for (let i = 0; i < solid.length; i++) d[i * 4 + 3] = Math.round(d[i * 4 + 3]! * solid[i]!);
      else if (on) for (let i = 0; i < solid.length; i++) solid[i]! += (1 - solid[i]!) * (d[i * 4 + 3]! / 255) * m.opacity;
      const box = boxOf(pixels);
      if (!box) return [];
      const name = once(o.name.toLowerCase().startsWith(part.name.toLowerCase()) ? `${o.name}${many ? ` ${layer.name}` : ""}` : `${label} ${o.name}`);
      const one = { name, pixels, box, opacity: m.opacity, blend, hidden: !on };
      if (!isSkinBlend(blend)) return [one];
      const { multiply, over } = skinPasses(blend, skinLumOf(doc, c));
      return [{ ...one, blend: "multiply", opacity: m.opacity * multiply }, { ...one, name: once(`${name} over`), blend: "normal", opacity: m.opacity * over }];
    });
    if (layers.length) groups.push({ name: once(label), layers });
  }
  return groups;
}

/** The kit as one layered PSD. */
export function exportPsd(doc: Doc, painting: Painting) {
  const groups = psdGroups(doc, painting);
  // The flat picture's see-through edges are kept mixed with white, as Photoshop keeps them.
  const merged = flat(doc, painting, doc.character), d = merged.data;
  for (let i = 0; i < d.length; i += 4) for (let n = 0; n < 3; n++) d[i + n] = Math.round(255 + ((d[i + n]! - 255) * d[i + 3]!) / 255);
  const file = psd(painting.w, painting.h, groups, merged);
  download(new Blob([file as BlobPart], { type: "image/vnd.adobe.photoshop" }), `${fileNames([doc.name || "character kit"], "-")[0]}.psd`);
}
