/** Drawings as finished colour pictures: what the shader shows, worked out pixel by pixel for files that go elsewhere. */
import { blended, isSkinBlend, skinBlended, skinLuminance } from "./paint/blend";
import { blendOf, hexRgb, isKept, rampOf, type Material } from "./paint/ramp";
import { isPlain, levelledRamp } from "./paint/levels";
import { carried, carryOf, edgesOf, type Carry } from "./paint/snap";
import type { Painting } from "./paint/painting";
import { axisOf, colourOf, listFor } from "./lists";
import { clampBuild, clipOf, DEFAULT_BUILD_BAND, excludeOf, layerFade, isOff, openingOf, materialOf, pictureKey, skinOf, snapOf, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";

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

/** The colour a drawing is shown in; nothing: it has one look. */
export type Shown = Pick<Shade, "id" | "colour"> | undefined;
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
export const cutNow = (doc: Doc, painting: Painting, c: Character, layer: Layer, option?: Option): string | undefined => {
  const key = clipOf(doc, c, layer, option);
  return key && painting.has(key) && painting.layer(key).bounds() ? key : undefined;
};
/** How an option's layer is carried from the opening it was drawn on to the one a character wears; nothing: it is as painted. */
export function carryNow(doc: Doc, painting: Painting, c: Character, layer: Layer, option: Option): Carry | undefined {
  const by = snapOf(doc, c, layer, option);
  if (!by || !painting.has(by.drawn) || !painting.has(by.worn)) return undefined;
  return carryOf(edgesOf(painting.layer(by.drawn).snapshot()), edgesOf(painting.layer(by.worn).snapshot()), painting.w);
}
/** The opening a layer has to fit, with its part: the one that cuts it, the one it follows or the one it leaves open. */
export function fitsTo(doc: Doc, layer: Layer): { part: Part; layer: Layer } | undefined {
  const all = [layer.clip, layer.snap, layer.exclude].flatMap((clip) => openingOf(doc, { ...layer, clip }) ?? []).filter((by) => !by.part.layers.some((l) => l.id === layer.id));
  // One in its own part goes with its option anyway. A mask says more about the shape than a painted layer does.
  return all.find((by) => by.layer.mask) ?? all[0];
}
/** One way a layer is made to fit: an option of its opening's part. No option: it fits them all. */
export type Cut = { part?: Part; option?: Option; name?: string; key?: string | undefined };
/** Every way a layer is made to fit, for places where pictures can't cut or move each other: it is needed once for each. */
export function cutsOf(doc: Doc, painting: Painting, layer: Layer): Cut[] {
  const by = fitsTo(doc, layer);
  if (!by) return [{}];
  const names = fileNames(by.part.options.map((o) => o.name), "_");
  const cuts = by.part.options.map((option, i) => ({ part: by.part, option, name: names[i]!, key: drawingOf(painting, option, by.layer) }));
  return cuts.some((c) => c.key) ? cuts : [{}];
}
/** A material as strongly as a character shows it. */
export const fadedFor = (doc: Doc, part: Part, layer: Layer, c: Character): Material => {
  const m = materialOf(doc, layer);
  const fade = layerFade(c, part, layer);
  return fade === 1 ? m : { ...m, opacity: m.opacity * fade };
};
const rampFor = (doc: Doc, key: string, m: Material, shade: Shown) => {
  const colour = shade?.colour ?? "";
  const levels = doc.levels?.[key];
  return levelledRamp(rampOf(m, colour, shade?.id), isPlain(levels) ? undefined : levels);
};
/** Whether a layer needs its blend to look right. Black laid on top does the same as darkening by a grey; anything else does. */
export function tinted(doc: Doc, layer: Layer): boolean {
  const m = materialOf(doc, layer);
  if (blendOf(m) === "normal") return false;
  if (isKept(m)) return true;
  const shades = shadesOf(doc, layer);
  return (shades.length ? shades : [undefined]).some((s) => {
    const r = rampFor(doc, "", m, s);
    for (let i = 0; i < r.length; i += 4) if (r[i] !== r[i + 1] || r[i] !== r[i + 2]) return true;
    return false;
  });
}

/**
 * The drawing's pixels in colour. `whole`: opacity is in the pixels too, for a file that is simply laid on top.
 * A layer that darkens is then as see-through as it can be: right with Multiply, and nearest to right without it
 * (exactly right where it darkens by a grey). `under`: what it will lie on, to look right on that without Multiply.
 * Overlay and Soft light can't be told in see-through pixels: without `under` the picture is as it is.
 * `cut`: the opening that cuts it. `carry`: from the opening it was drawn on to the one worn.
 */
export function coloured(doc: Doc, painting: Painting, key: string, m: Material, shade: Shown, whole: boolean, under?: ImageData, cut?: string, skinLum?: number, carry?: Carry): ImageData {
  // One that keeps its colours is its own ramp: each pixel is looked up in itself.
  const kept = isKept(m), ramp = rampFor(doc, key, m, shade);
  const lum = skinLum ?? (() => { const [sr, sg, sb] = hexRgb(skinOf(doc, doc.character)); return skinLuminance(sr / 255, sg / 255, sb / 255); })();
  const data = painting.layer(key).snapshot(), d = data.data;
  if (carry) d.set(carried(data, carry));
  if (cut) { const by = painting.layer(cut).snapshot().data; for (let i = 3; i < d.length; i += 4) d[i] = Math.round((d[i]! * by[i]!) / 255); }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const from = kept ? d : ramp, g = kept ? i : d[i]! * 4, r = from[g]!, gr = from[g + 1]!, b = from[g + 2]!;
    d[i] = r; d[i + 1] = gr; d[i + 2] = b;
  }
  return whole ? laid(data, m, lum, under) : data;
}
/** Coloured pixels with their opacity and blend worked in, as `whole` in `coloured` says. Changes them. */
function laid(data: ImageData, m: Material, lum: number, under: ImageData | undefined): ImageData {
  const d = data.data, u = under?.data, blend = blendOf(m);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i]!, gr = d[i + 1]!, b = d[i + 2]!;
    if (u && isSkinBlend(blend)) {
      const a = (d[i + 3]! / 255) * m.opacity;
      const a1 = (blend === "skin-ink" ? 0.8 : 0.68) * a;
      const a2 = (blend === "skin-ink" ? 0.08 + 0.24 * (1 - lum) : 0.14 + 0.28 * (1 - lum)) * a;
      const outA = a1 + a2 - a1 * a2;
      if (outA > 0 && u[i + 3]) {
        for (let n = 0; n < 3; n++) {
          const underC = u[i + n]! / 255, topC = [r, gr, b][n]! / 255;
          const blendedC = skinBlended(blend, underC, topC, a, lum);
          d[i + n] = Math.round(Math.min(1, Math.max(0, (blendedC - underC * (1 - outA)) / outA)) * 255);
        }
        d[i + 3] = Math.round(outA * u[i + 3]!);
      } else {
        d[i + 3] = 0;
      }
    } else if (u && (blend === "overlay" || blend === "soft-light")) {
      for (let n = 0; n < 3; n++) d[i + n] = Math.round(blended(blend, u[i + n]! / 255, [r, gr, b][n]! / 255) * 255);
      // Nothing shows where there is nothing under it.
      d[i + 3] = Math.round((d[i + 3]! * m.opacity * u[i + 3]!) / 255);
    } else if (blend === "multiply") {
      const low = Math.min(r, gr, b), k = low < 255 ? 255 / (255 - low) : 0;
      // How much of each colour is left where the most is taken away: none of that one, more of the others.
      for (let n = 0; n < 3; n++) d[i + n] = Math.round(([r, gr, b][n]! - low) * k * (u?.[i + 3] ? u[i + n]! / 255 : 1));
      d[i + 3] = Math.round(d[i + 3]! * m.opacity * (1 - low / 255));
    } else {
      d[i + 3] = Math.round(d[i + 3]! * m.opacity);
    }
  }
  return data;
}

function warpBuild(src: ImageData, build: number, start: number, end: number): ImageData {
  const { width: w, height: h, data: s } = src;
  const out = new ImageData(w, h), d = out.data;
  const span = Math.max(1e-6, end - start);
  for (let y = 0; y < h; y++) {
    const ny = (y + 0.5) / h;
    const raw = Math.min(1, Math.max(0, (ny - start) / span));
    const t = raw * raw * (3 - 2 * raw);
    const sx = 1 + build * t;
    for (let x = 0; x < w; x++) {
      const fx = ((x + 0.5) / w - 0.5) / sx + 0.5;
      if (fx < 0 || fx >= 1) continue;
      const gx = fx * w - 0.5;
      const x0 = Math.floor(gx), x1 = x0 + 1, f = gx - x0;
      const c0 = Math.max(0, Math.min(w - 1, x0)), c1 = Math.max(0, Math.min(w - 1, x1));
      const i0 = (y * w + c0) * 4, i1 = (y * w + c1) * 4, di = (y * w + x) * 4;
      const a0 = s[i0 + 3]! / 255, a1 = s[i1 + 3]! / 255;
      const a = a0 * (1 - f) + a1 * f;
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) {
        const premul = s[i0 + c]! * a0 * (1 - f) + s[i1 + c]! * a1 * f;
        d[di + c] = Math.round(premul / a);
      }
      d[di + 3] = Math.round(a * 255);
    }
  }
  return out;
}

/** The skin luminance the skin blends look at, on a character. */
export function skinLumOf(doc: Doc, c: Character): number {
  const [r, g, b] = hexRgb(skinOf(doc, c));
  return skinLuminance(r / 255, g / 255, b / 255);
}
/**
 * An option's drawing on a layer in colour, made to fit the openings a character has: carried to its eye shape and cut.
 * Nothing: it has no drawing there. `whole`: as in `coloured`. `cut`: what cuts it.
 */
export function fitted(doc: Doc, painting: Painting, c: Character, layer: Layer, o: Option, m: Material, shade: Shown, whole: boolean, cut: string | undefined, under?: ImageData): ImageData | undefined {
  const key = drawingOf(painting, o, layer);
  if (!key) return undefined;
  const top = coloured(doc, painting, key, m, shade, whole, under, cut, skinLumOf(doc, c), carryNow(doc, painting, c, layer, o));
  const hole = excludeOf(doc, c, layer, o);
  if (hole && painting.has(hole) && painting.layer(hole).bounds()) {
    const d = top.data, by = painting.layer(hole).snapshot().data;
    for (let i = 3; i < d.length; i += 4) d[i] = Math.round((d[i]! * (255 - by[i]!)) / 255);
  }
  return top;
}
/** An option's drawing on a layer as a character wears it: fitted, as strong as it is there and widened with its build. */
export function placed(doc: Doc, painting: Painting, c: Character, part: Part, layer: Layer, o: Option, whole: boolean, under?: ImageData): ImageData | undefined {
  const build = layer.warpsWithBuild && c.build ? clampBuild(c.build) / 100 : 0, band = doc.buildBand ?? DEFAULT_BUILD_BAND;
  const m = fadedFor(doc, part, layer, c), by = !!build && !!under;
  // What is mixed with what is under it has to be where it will be first.
  const top = fitted(doc, painting, c, layer, o, m, shadeNow(doc, layer, c), whole && !by, cutNow(doc, painting, c, layer, o), by ? undefined : under);
  if (!top || !build) return top;
  const wide = warpBuild(top, build, band.start, band.end);
  return by && whole ? laid(wide, m, skinLumOf(doc, c), under) : wide;
}

/** The character as one picture, the way the app shows it. `below`: only what is behind that layer. */
export function flat(doc: Doc, painting: Painting, c: Character, below?: Layer): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = painting.w;
  canvas.height = painting.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const skinLum = skinLumOf(doc, c);
  for (const { part, layer } of stacked(doc)) {
    if (layer.id === below?.id) break;
    if (isOff(c, layer)) continue;
    const m = fadedFor(doc, part, layer, c), blend = blendOf(m);
    for (const o of wornOf(c, part)) {
      const top = placed(doc, painting, c, part, layer, o, blend === "normal");
      if (!top) continue;
      if (blend === "normal") {
        ctx.drawImage(canvasOf(top), 0, 0);
        continue;
      }
      // Not the canvas's own blends: they also paint where there is nothing underneath.
      const all = ctx.getImageData(0, 0, painting.w, painting.h), d = all.data, t = top.data;
      if (isSkinBlend(blend)) {
        for (let i = 0; i < d.length; i += 4) {
          const a = (t[i + 3]! / 255) * m.opacity;
          if (a && d[i + 3]) {
            for (let n = 0; n < 3; n++) d[i + n] = Math.round(skinBlended(blend, d[i + n]! / 255, t[i + n]! / 255, a, skinLum) * 255);
          }
        }
      } else {
        for (let i = 0; i < d.length; i += 4) {
          const a = (t[i + 3]! / 255) * m.opacity;
          if (a) for (let n = 0; n < 3; n++) d[i + n] = Math.round(d[i + n]! * (1 - a) + 255 * a * blended(blend, d[i + n]! / 255, t[i + n]! / 255));
        }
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
