/** Drawings as finished colour pictures: what the shader shows, worked out pixel by pixel for files that go elsewhere. */
import { blended } from "./paint/blend";
import { blendOf, isKept, rampOf, type Colours, type Material } from "./paint/ramp";
import { isPlain, levelledRamp } from "./paint/levels";
import type { Painting } from "./paint/painting";
import { axisOf, colourOf, listFor } from "./lists";
import { clipOf, fadeOf, openingOf, materialOf, pictureKey, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";

export const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** A colour a layer can be had in, and what it is called in file names. */
export type Shade = { id: string; name: string; colour: string };

/** Names made safe for files, none twice: words joined by `by`. */
export function fileNames(names: readonly string[], by: string): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const words = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const plain = words.join(by) || "x";
    let one = plain;
    for (let n = 2; used.has(one); n++) one = `${plain}${by || "n"}${n}`;
    used.add(one);
    return one;
  });
}

/** Every colour a layer is had in: its list. None: it has one look. */
export function shadesOf(doc: Doc, layer: Layer): Shade[] {
  const axis = axisOf(doc, layer);
  if (!axis) return [];
  const { colours } = listFor(doc, axis), names = fileNames(colours.map((c) => c.name), "_");
  return colours.map((c, i) => ({ id: c.id, name: names[i]!, colour: c.colour }));
}
/** The colour a character shows a layer in. */
export function shadeNow(doc: Doc, layer: Layer, c: Character = doc.character): Shade | undefined {
  const axis = axisOf(doc, layer), id = axis && colourOf(doc, c, axis).id;
  return shadesOf(doc, layer).find((s) => s.id === id);
}

/** An option's drawing on a layer, if there is anything on it. */
export function drawingOf(painting: Painting, o: Option, l: Layer): string | undefined {
  const key = pictureKey(o, l);
  return painting.has(key) && painting.layer(key).bounds() ? key : undefined;
}
/** What an opening cuts a layer to on a character; nothing: it is whole. */
export const cutNow = (doc: Doc, painting: Painting, c: Character, layer: Layer): string | undefined => {
  const key = clipOf(doc, c, layer);
  return key && painting.has(key) && painting.layer(key).bounds() ? key : undefined;
};
/** One way a layer is cut: by an option of its opening's part. No option: it isn't cut by anything. */
export type Cut = { option?: Option; name?: string; key?: string | undefined };
/** Every way a layer is cut, for places where pictures can't cut each other: it is needed once for each. */
export function cutsOf(doc: Doc, painting: Painting, layer: Layer): Cut[] {
  const by = openingOf(doc, layer);
  if (!by) return [{}];
  const names = fileNames(by.part.options.map((o) => o.name), "_");
  const cuts = by.part.options.map((option, i) => ({ option, name: names[i]!, key: drawingOf(painting, option, by.layer) }));
  return cuts.some((c) => c.key) ? cuts : [{}];
}
/** A material as strongly as a character shows it. */
export const fadedFor = (doc: Doc, part: Part, layer: Layer, c: Character): Material => {
  const m = materialOf(doc, layer), fade = fadeOf(c, part);
  return fade === 1 ? m : { ...m, opacity: m.opacity * fade };
};
const rampFor = (doc: Doc, key: string, m: Material, colour: string) => {
  const all: Colours = { skin: colour, hair: colour, eyes: colour, brows: colour, beard: colour }, levels = doc.levels?.[key];
  return levelledRamp(rampOf(m, all, colour || undefined), isPlain(levels) ? undefined : levels);
};
/** Whether a layer needs its blend to look right. Black laid on top does the same as darkening by a grey; anything else does. */
export function tinted(doc: Doc, layer: Layer): boolean {
  const m = materialOf(doc, layer);
  if (blendOf(m) === "normal") return false;
  if (isKept(m)) return true;
  const colours = shadesOf(doc, layer).map((s) => s.colour);
  return (colours.length ? colours : [""]).some((c) => {
    const r = rampFor(doc, "", m, c);
    for (let i = 0; i < r.length; i += 4) if (r[i] !== r[i + 1] || r[i] !== r[i + 2]) return true;
    return false;
  });
}

/**
 * The drawing's pixels in colour. `whole`: opacity is in the pixels too, for a file that is simply laid on top.
 * A layer that darkens is then as see-through as it can be: right with Multiply, and nearest to right without it
 * (exactly right where it darkens by a grey). `under`: what it will lie on, to look right on that without Multiply.
 * Overlay and Soft light can't be told in see-through pixels: without `under` the picture is as it is.
 * `cut`: the opening that cuts it.
 */
export function coloured(doc: Doc, painting: Painting, key: string, m: Material, colour: string, whole: boolean, under?: ImageData, cut?: string): ImageData {
  // One that keeps its colours is its own ramp: each pixel is looked up in itself.
  const kept = isKept(m), blend = blendOf(m), ramp = rampFor(doc, key, m, colour);
  const data = painting.layer(key).snapshot(), d = data.data, u = under?.data;
  if (cut) { const by = painting.layer(cut).snapshot().data; for (let i = 3; i < d.length; i += 4) d[i] = Math.round((d[i]! * by[i]!) / 255); }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const from = kept ? d : ramp, g = kept ? i : d[i]! * 4, r = from[g]!, gr = from[g + 1]!, b = from[g + 2]!;
    if (whole && u && (blend === "overlay" || blend === "soft-light")) {
      for (let n = 0; n < 3; n++) d[i + n] = Math.round(blended(blend, u[i + n]! / 255, [r, gr, b][n]! / 255) * 255);
      // Nothing shows where there is nothing under it.
      d[i + 3] = Math.round((d[i + 3]! * m.opacity * u[i + 3]!) / 255);
    } else if (whole && blend === "multiply") {
      const low = Math.min(r, gr, b), k = low < 255 ? 255 / (255 - low) : 0;
      // How much of each colour is left where the most is taken away: none of that one, more of the others.
      for (let n = 0; n < 3; n++) d[i + n] = Math.round(([r, gr, b][n]! - low) * k * (u?.[i + 3] ? u[i + n]! / 255 : 1));
      d[i + 3] = Math.round(d[i + 3]! * m.opacity * (1 - low / 255));
    } else {
      d[i] = r; d[i + 1] = gr; d[i + 2] = b;
      if (whole) d[i + 3] = Math.round(d[i + 3]! * m.opacity);
    }
  }
  return data;
}
/** The character as one picture, the way the app shows it. `below`: only what is behind that layer. */
export function flat(doc: Doc, painting: Painting, c: Character, below?: Layer): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = painting.w;
  canvas.height = painting.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  for (const { part, layer } of stacked(doc)) {
    if (layer.id === below?.id) break;
    const m = fadedFor(doc, part, layer, c), blend = blendOf(m), colour = shadeNow(doc, layer, c)?.colour ?? "", cut = cutNow(doc, painting, c, layer);
    for (const o of wornOf(c, part)) {
      const key = drawingOf(painting, o, layer);
      if (!key) continue;
      const top = coloured(doc, painting, key, m, colour, blend === "normal", undefined, cut);
      if (blend === "normal") { ctx.drawImage(canvasOf(top), 0, 0); continue; }
      // Not the canvas's own blends: they also paint where there is nothing underneath.
      const all = ctx.getImageData(0, 0, painting.w, painting.h), d = all.data, t = top.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = (t[i + 3]! / 255) * m.opacity;
        if (a) for (let n = 0; n < 3; n++) d[i + n] = Math.round(d[i + n]! * (1 - a) + 255 * a * blended(blend, d[i + n]! / 255, t[i + n]! / 255));
      }
      ctx.putImageData(all, 0, 0);
    }
  }
  return ctx.getImageData(0, 0, painting.w, painting.h);
}
export function canvasOf(data: ImageData): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = data.width;
  c.height = data.height;
  c.getContext("2d")!.putImageData(data, 0, 0);
  return c;
}
/** A part's layers that are pictures: its openings only cut others. */
export const drawnLayers = (p: Part) => p.layers.filter((l) => !l.mask);
/** Every layer that is a picture, with its part, back to front. */
export const stacked = (doc: Doc): { part: Part; layer: Layer }[] =>
  doc.stack.flatMap((id) => doc.parts.flatMap((part) => part.layers.filter((l) => l.id === id && !l.mask).map((layer) => ({ part, layer }))));
