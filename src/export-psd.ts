import type { Painting } from "./paint/painting";
import { materialOf, wornOf, type Doc } from "./kit";
import { canvasOf, coloured, drawingOf, fileNames, shadeNow, stacked } from "./bake";
import { psd, type PsdGroup } from "./psd";
import { download } from "./App";

/** The kit as one layered PSD in the character's colours: a group per part (per layer, where a part has several), a layer per option, what isn't worn hidden. */
export function exportPsd(doc: Doc, painting: Painting) {
  const whole = document.createElement("canvas");
  whole.width = painting.w;
  whole.height = painting.h;
  const ctx = whole.getContext("2d")!, used = new Set<string>();
  // Programs that read a PSD part by part need every name once.
  const once = (name: string) => { let one = name; for (let n = 2; used.has(one); n++) one = `${name} (${n})`; used.add(one); return one; };
  const groups: PsdGroup[] = [];
  for (const { part, layer } of stacked(doc)) {
    const m = materialOf(doc, layer), colour = shadeNow(doc, layer)?.colour ?? "", worn = wornOf(doc.character, part);
    const label = part.layers.length > 1 ? `${part.name} ${layer.name}` : part.name;
    const layers = part.options.flatMap((o) => {
      const key = drawingOf(painting, o, layer);
      if (!key) return [];
      const on = worn.some((w) => w.id === o.id);
      if (on) ctx.drawImage(canvasOf(coloured(doc, painting, key, m, colour, true)), 0, 0);
      const name = once(o.name.toLowerCase().startsWith(part.name.toLowerCase()) ? `${o.name}${part.layers.length > 1 ? ` ${layer.name}` : ""}` : `${label} ${o.name}`);
      return [{ name, pixels: coloured(doc, painting, key, m, colour, false), box: painting.layer(key).bounds()!, opacity: m.opacity, multiply: !!m.multiply, hidden: !on }];
    });
    if (layers.length) groups.push({ name: once(label), layers });
  }
  // The flat picture's see-through edges are kept mixed with white, as Photoshop keeps them.
  const merged = ctx.getImageData(0, 0, painting.w, painting.h), d = merged.data;
  for (let i = 0; i < d.length; i += 4) for (let n = 0; n < 3; n++) d[i + n] = Math.round(255 + ((d[i + n]! - 255) * d[i + 3]!) / 255);
  const file = psd(painting.w, painting.h, groups, merged);
  download(new Blob([file as BlobPart], { type: "image/vnd.adobe.photoshop" }), `${fileNames([doc.name || "character kit"], "-")[0]}.psd`);
}
