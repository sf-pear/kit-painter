/** Drawings as finished colour pictures: what the shader shows, worked out pixel by pixel for files that go elsewhere. */
import { OWN_COLOUR, rampOf, type Colours, type Material, type Source } from "./paint/ramp";
import { isPlain, levelledRamp } from "./paint/levels";
import type { Painting } from "./paint/painting";
import { EYE_COLOURS, HAIR_COLOURS, OWN_COLOURS, materialOf, ownColourOf, pictureKey, skinOf, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";

export const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** A colour a layer can be had in: what it is called in file names, and the character's colours that give it. */
export type Shade = { name: string; colour: string };
const NAMES: Partial<Record<Source, Record<string, string>>> = {
  hair: named(HAIR_COLOURS, ["black", "brown", "auburn", "blonde", "silver", "blue", "green", "purple"]),
  eyes: named(EYE_COLOURS, ["amber", "green", "blue", "brown", "violet", "red"]),
  own: named(OWN_COLOURS, ["cream", "charcoal", "red", "orange", "gold", "green", "blue", "purple"]),
};
function named(colours: readonly string[], names: readonly string[]) { return Object.fromEntries(colours.map((c, i) => [c, names[i]!])); }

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

/** The characters whose colours an export covers: the one on the canvas and the ones kept in Build. */
const characters = (doc: Doc): Character[] => [doc.character, ...doc.saved];
/** Every colour a layer is needed in: all skin tones, the colours offered and any a character has. None: it has one look. */
export function shadesOf(doc: Doc, layer: Layer): Shade[] {
  const { source } = materialOf(doc, layer), all = characters(doc);
  if (source === "none") return [];
  if (source === "skin") { const names = fileNames(doc.tones.map((t) => t.name), "_"); return doc.tones.map((t, i) => ({ name: names[i]!, colour: t.colour })); }
  const list = source === "hair" ? [...HAIR_COLOURS, ...all.map((c) => c.hair)]
    : source === "brows" ? [...HAIR_COLOURS, ...all.map((c) => c.brows ?? c.hair)]
    : source === "eyes" ? [...EYE_COLOURS, ...all.map((c) => c.eyes)]
    : [layer.colour ?? OWN_COLOUR, ...all.flatMap((c) => c.colours?.[layer.id] ?? [])];
  const names = NAMES[source === "brows" ? "hair" : source] ?? {};
  return [...new Set(list.map((c) => c.toLowerCase()))].map((colour) => ({ colour, name: names[colour] ?? `c${colour.slice(1)}` }));
}
/** The colour a character shows a layer in. */
export function shadeNow(doc: Doc, layer: Layer, c: Character = doc.character): Shade | undefined {
  const { source } = materialOf(doc, layer);
  if (source === "none") return undefined;
  const colour = source === "skin" ? skinOf(doc, c) : source === "hair" ? c.hair : source === "brows" ? c.brows ?? c.hair : source === "eyes" ? c.eyes : ownColourOf(c, layer);
  const all = shadesOf(doc, layer);
  // Two tones may share a colour: the one the character has.
  const tone = source === "skin" ? all[doc.tones.findIndex((t) => t.id === c.toneId)] : undefined;
  return tone ?? all.find((s) => s.colour.toLowerCase() === colour.toLowerCase());
}

/** An option's drawing on a layer, if there is anything on it. */
export function drawingOf(painting: Painting, o: Option, l: Layer): string | undefined {
  const key = pictureKey(o, l);
  return painting.has(key) && painting.layer(key).bounds() ? key : undefined;
}
const rampFor = (doc: Doc, key: string, m: Material, colour: string) => {
  const all: Colours = { skin: colour, hair: colour, eyes: colour, brows: colour }, levels = doc.levels?.[key];
  return levelledRamp(rampOf(m, all, colour || undefined), isPlain(levels) ? undefined : levels);
};
/** Whether a layer darkens in a colour, not only toward black. Black laid on top does the same as darkening by a grey; a colour needs Multiply. */
export function tinted(doc: Doc, layer: Layer): boolean {
  const m = materialOf(doc, layer);
  if (!m.multiply) return false;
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
 */
export function coloured(doc: Doc, painting: Painting, key: string, m: Material, colour: string, whole: boolean, under?: ImageData): ImageData {
  const ramp = rampFor(doc, key, m, colour);
  const data = painting.layer(key).snapshot(), d = data.data, u = under?.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const g = d[i]! * 4, r = ramp[g]!, gr = ramp[g + 1]!, b = ramp[g + 2]!;
    if (whole && m.multiply) {
      const low = Math.min(r, gr, b), k = low < 255 ? 255 / (255 - low) : 0;
      // How much of each colour is left where the most is taken away: none of that one, more of the others.
      for (let n = 0; n < 3; n++) d[i + n] = Math.round((ramp[g + n]! - low) * k * (u?.[i + 3] ? u[i + n]! / 255 : 1));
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
    const m = materialOf(doc, layer), colour = shadeNow(doc, layer, c)?.colour ?? "";
    for (const o of wornOf(c, part)) {
      const key = drawingOf(painting, o, layer);
      if (!key) continue;
      const top = coloured(doc, painting, key, m, colour, !m.multiply);
      if (!m.multiply) { ctx.drawImage(canvasOf(top), 0, 0); continue; }
      // Not the canvas's own "multiply": that also paints where there is nothing underneath.
      const all = ctx.getImageData(0, 0, painting.w, painting.h), d = all.data, t = top.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = (t[i + 3]! / 255) * m.opacity;
        if (a) for (let n = 0; n < 3; n++) d[i + n] = Math.round(d[i + n]! * (1 - a * (1 - t[i + n]! / 255)));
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
/** Every layer with its part, back to front. */
export const stacked = (doc: Doc): { part: Part; layer: Layer }[] =>
  doc.stack.flatMap((id) => doc.parts.flatMap((part) => part.layers.filter((l) => l.id === id).map((layer) => ({ part, layer }))));
