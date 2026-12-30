import { pictureKey, skinOf, snapOf, stackOf, wornOf, type Doc } from "./kit";
import { createToneMapper, type ToneMapper } from "./paint/tone-map";
import { read } from "./store";
import { readKept } from "./kept";

/** The longer side, in pixels: twice what the kit switcher shows, for sharp screens. */
const SIDE = 96;
/** One for every picture, made when the first is asked for: a browser allows only a few. */
let mapper: ToneMapper | undefined;

/** A small picture of a kit's character, from what is kept in this browser: the kit needn't be open. `doc`: the open kit as it is now. */
export async function kitPicture(id: string, open?: Doc): Promise<string | undefined> {
  try {
    const doc = open ?? await readKept(id);
    if (!doc) return undefined;
    const k = SIDE / Math.max(doc.width, doc.height);
    const w = Math.max(1, Math.round(doc.width * k)), h = Math.max(1, Math.round(doc.height * k));
    const layers = new Map<string, HTMLCanvasElement>();
    // What is worn, and the openings it was drawn on.
    const keys = new Set(doc.parts.flatMap((p) => wornOf(doc.character, p).flatMap((o) => p.layers.flatMap((l) => [pictureKey(o, l), snapOf(doc, doc.character, l, o)?.drawn].filter((k) => k !== undefined)))));
    for (const key of keys) {
      const blob = await read<Blob>(`picture:${id}:${key}`);
      if (!blob) continue;
      const picture = await createImageBitmap(blob);
      const small = canvas(w, h), ctx = small.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture, 0, 0, w, h);
      picture.close();
      layers.set(key, small);
    }
    // From here on without waiting, so two pictures never share the mapper.
    mapper ??= createToneMapper(w, h);
    mapper.resize(w, h);
    for (const [key, layer] of layers) mapper.setLayer(key, layer);
    const out = canvas(w, h);
    mapper.render(stackOf(doc, doc.character, skinOf(doc, doc.character)), out);
    return out.toDataURL("image/png");
  } catch {
    // Only a picture in a list: the kit is there without it.
    return undefined;
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
