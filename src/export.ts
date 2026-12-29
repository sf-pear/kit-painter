import { zipSync, strToU8 } from "fflate";
import { DEFAULT_MATERIALS, OWN_COLOUR, isFixed, rampOf, type Material } from "./paint/ramp";
import type { Painting } from "./paint/painting";
import { pngOf } from "./paint/surface";
import { EYE_COLOURS, HAIR_COLOURS, fadeOf, openingOf, materialOf, pickOf, pictureKey, wornOf, type Character, type Doc, type Part } from "./kit";
import { materialName } from "./copy";
import { download } from "./App";

/**
 * The kit as files a game engine takes: every option as the grey PNG it is kept as, every ramp as a 256×1 texture,
 * and the two small Godot shaders that put them together exactly as the app shows them.
 */
const SHADER = `shader_type canvas_item;
// Shows a grey kit picture through a colour ramp (a 256x1 texture from ramps/).
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform float opacity = 1.0;
// The opening that cuts it (the eyelids' cuts the iris); left unset, nothing is cut.
uniform sampler2D mask : hint_default_white, filter_linear, repeat_disable;

void fragment() {
	vec4 s = texture(TEXTURE, UV);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(c, s.a * opacity * texture(mask, UV).a);
}
`;
const INK_SHADER = `shader_type canvas_item;
render_mode blend_mul;
// Ink on skin (a tattoo): darkens what is under it, so the skin's shading shows through.
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform float opacity = 0.78;
uniform sampler2D mask : hint_default_white, filter_linear, repeat_disable;

void fragment() {
	vec4 s = texture(TEXTURE, UV);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(mix(vec3(1.0), c, s.a * opacity * texture(mask, UV).a), 1.0);
}
`;
const README = `Kit Painter export

slots/<slot>/<option>-<layer>.png   every drawing, grey + see-through, all the same size: stack them at 0,0
ramps/<material>-<colour>.png   256x1 colour ramps
kit.json   the layers back to front, the slots and their options, the skin tones, the presets
kit_ramp.gdshader, kit_ink.gdshader   Godot 4 shaders

In kit.json everything has an "id" and a "name". Save ids in your game: they stay the same when something is renamed
in the app. Names are for people, and the files are named after them, so take a file's name from kit.json.
"format" is the number of how kit.json is written. It goes up when that changes.

In Godot: one Sprite2D (or TextureRect) per layer in "stack", in that order, each showing the PNG of the option picked
for its slot: that option's "files", by the layer's id. Give it a ShaderMaterial with kit_ramp.gdshader, or
kit_ink.gdshader where the layer says "multiply": true. Set "opacity" to the layer's opacity and "ramp" to its
material's ramp. Which one follows the layer's "source":
  skin          the tone's "ramps": ramps/<material>-<ramps>.png
  hair, eyes    ramps/<material>-<that colour>.png
  brows         ramps/<material>-<the preset's "brows" colour>.png
  beard         ramps/<material>-<the preset's "beard" colour>.png
  own           the ramp named in the stack; a preset that wears it in another colour says so under "colours", by the
                layer's id: use ramps/<material>-<that colour>.png
  none          ramps/<material>.png
<material> is the material's "file" in "materials", which also has the steps each ramp was made from.
A slot marked "many" can show several of its options at once: one
sprite per option worn.

A layer with a "clip" is cut by the opening with that id: set "mask" to the opening's PNG of the option worn in its
slot, and set it again whenever that option changes. Openings are never shown, so they aren't in the stack. An option
whose opening has nothing on it (it is missing from the opening's "files") cuts nothing: leave "mask" unset.
A slot with "fades": true (freckles, ageing) shows as strongly as the preset's "fades" says, 0 to 1: multiply the
layer's opacity by it.

Checked in Godot 4.7 (Forward+ and Compatibility): with the PNGs imported as Godot imports them by default, the
result matches the app except for the faintest edge pixels, which you won't see. For a match to the last pixel,
turn off "Fix Alpha Border" in the PNGs' import settings; keep it on if the sprites are shown scaled. Leave
"HDR 2D" off in the project settings: it changes how the greys are read.
`;

/** How kit.json is written: goes up when a game that reads it would have to change. */
const GAME_FORMAT = 1;
const safe = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

function rampPng(ramp: Uint8Array): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 1;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(ramp), 256, 1), 0, 0);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
}

/** The first of `name`, `name-2`, `name-3`… that `free` takes. */
function numbered(name: string, free: (name: string) => boolean, by = "-"): string {
  let one = name;
  for (let n = 2; !free(one); n++) one = `${name}${by}${n}`;
  return one;
}
/** A name for each thing, none twice. */
function unique<T extends { id: string }>(list: readonly T[], name: (x: T) => string, by?: string): (x: { id: string }) => string {
  const names = new Map<string, string>(), used = new Set<string>();
  for (const x of list) {
    const one = numbered(name(x), (n) => !used.has(n), by);
    used.add(one);
    names.set(x.id, one);
  }
  return (x) => names.get(x.id)!;
}

/**
 * What each material is called in file names: the ones every kit starts with keep their short names. `endings`: what
 * its ramps' names end with, so that "Skin" in "Pale" and a material called "Skin pale" stay apart too.
 */
function materialFiles(materials: readonly Material[], endings: (m: Material) => string[]): (m: Material) => string {
  const names = new Map<string, string>(), used = new Set<string>(), files = new Set<string>();
  for (const m of [...materials].sort((a, b) => Number(isDefault(b)) - Number(isDefault(a)))) {
    const plain = isDefault(m) ? m.id : safe(materialName(m));
    const ends = [...new Set(endings(m))];
    const name = numbered(plain, (n) => !used.has(n) && !ends.some((e) => files.has(n + e)));
    used.add(name);
    for (const e of ends) files.add(name + e);
    names.set(m.id, name);
  }
  return (m) => names.get(m.id) ?? m.id;
}
const isDefault = (m: Material) => DEFAULT_MATERIALS.some((d) => d.id === m.id);

/** Every colour a material is needed in, where the skin tones don't say: the ones offered, and the ones characters have. */
function coloursFor(doc: Doc, m: Material): string[] {
  const characters = [doc.character, ...doc.saved];
  const layers = doc.parts.flatMap((p) => p.layers).filter((l) => l.material === m.id);
  switch (m.source) {
    case "hair": return [...new Set([...HAIR_COLOURS, ...characters.map((c) => c.hair)])];
    case "brows": return [...new Set([...HAIR_COLOURS, ...characters.map((c) => c.brows ?? c.hair)])];
    case "beard": return [...new Set([...HAIR_COLOURS, ...characters.map((c) => c.beard ?? c.hair)])];
    case "eyes": return [...new Set([...EYE_COLOURS, ...characters.map((c) => c.eyes)])];
    case "own": return [...new Set(layers.flatMap((l) => [l.colour ?? OWN_COLOUR, ...characters.flatMap((c) => c.colours?.[l.id] ?? [])]))];
    default: return [];
  }
}

export async function exportForGodot(doc: Doc, painting: Painting) {
  const files: Record<string, Uint8Array> = {
    "README.txt": strToU8(README),
    "kit_ramp.gdshader": strToU8(SHADER),
    "kit_ink.gdshader": strToU8(INK_SHADER),
  };
  const folder = unique(doc.parts, (p) => safe(p.name));
  // Kept by drawing. The whole name is compared: "A b" on "C" and "A" on "B c" are both a-b-c.
  const file = new Map<string, string>();
  for (const p of doc.parts) {
    const used = new Set<string>();
    for (const o of p.options) for (const l of p.layers) {
      const name = numbered(p.layers.length > 1 ? `${safe(o.name)}-${safe(l.name)}` : safe(o.name), (n) => !used.has(n));
      used.add(name);
      file.set(pictureKey(o, l), `${name}.png`);
    }
  }
  for (const p of doc.parts) {
    for (const o of p.options) {
      for (const l of p.layers) {
        const key = pictureKey(o, l);
        if (painting.has(key)) files[`slots/${folder(p)}/${file.get(key)!}`] = await bytes(await pngOf(painting.layer(key).baked(doc.levels?.[key])));
      }
    }
  }
  const presets = [{ ...doc.character, id: "current", name: "Current" }, ...doc.saved];
  const layers = doc.parts.flatMap((p) => p.layers);
  const used = doc.materials.filter((m) => layers.some((l) => l.material === m.id));
  const toneFile = unique(doc.tones, (t) => safe(t.name));
  const nameOf = materialFiles(used, (m) => (m.source === "skin" ? doc.tones.map((t) => `-${toneFile(t)}`) : m.source === "none" ? [""] : coloursFor(doc, m).map((c) => `-${safe(c)}`)));
  const ramp = async (m: Material, colour: string, name = safe(colour)) => {
    files[`ramps/${nameOf(m)}${name ? `-${name}` : ""}.png`] = await bytes(await rampPng(rampOf(m, { skin: colour, hair: colour, eyes: colour, brows: colour, beard: colour }, colour)));
  };
  for (const m of used) {
    if (m.source === "skin") for (const t of doc.tones) await ramp(m, t.colour, toneFile(t));
    else if (m.source === "none") await ramp(m, "", "");
    else for (const colour of coloursFor(doc, m)) await ramp(m, colour);
  }

  // Everything has an id, which stays the same when it is renamed, and points at other things by theirs.
  const worn = (c: Character, p: Part) => pickOf(c, p)?.id ?? null;
  const kit = {
    format: GAME_FORMAT,
    width: painting.w,
    height: painting.h,
    stack: doc.stack.flatMap((id) => {
      const p = doc.parts.find((x) => x.layers.some((l) => l.id === id));
      const l = p?.layers.find((x) => x.id === id);
      if (!p || !l || l.mask) return [];
      const by = openingOf(doc, l), m = materialOf(doc, l), own = l.colour ?? OWN_COLOUR;
      return [{ id: l.id, name: l.name, slot: p.id, material: m.id, source: m.source, ...(m.source === "own" ? { colour: own, ramp: `${nameOf(m)}-${safe(own)}.png` } : m.source === "none" ? { ramp: `${nameOf(m)}.png` } : {}), opacity: m.opacity, multiply: !!m.multiply, ...(by ? { clip: by.layer.id } : {}) }];
    }),
    // The openings that cut something, by the options they are painted for.
    openings: doc.parts.flatMap((p) => p.layers.filter((l) => l.mask).map((l) => ({ id: l.id, name: l.name, slot: p.id, files: Object.fromEntries(p.options.filter((o) => painting.has(pictureKey(o, l)) && painting.layer(pictureKey(o, l)).bounds()).map((o) => [o.id, file.get(pictureKey(o, l))!])) }))),
    materials: used.map((m) => ({ id: m.id, name: materialName(m), file: nameOf(m), source: m.source, base: m.base, opacity: m.opacity, multiply: !!m.multiply, steps: m.steps.map((x) => (isFixed(x) ? { at: x.at, colour: x.fixed } : x)) })),
    slots: doc.parts.map((p) => ({
      id: p.id,
      name: p.name,
      folder: folder(p),
      canBeEmpty: !!p.canBeEmpty || !!p.many,
      many: !!p.many,
      ...(p.group ? { group: p.group } : {}),
      ...(p.fades ? { fades: true } : {}),
      options: p.options.map((o) => ({ id: o.id, name: o.name, files: Object.fromEntries(p.layers.map((l) => [l.id, file.get(pictureKey(o, l))!])) })),
    })),
    tones: doc.tones.map((t) => ({ id: t.id, name: t.name, colour: t.colour, ramps: toneFile(t) })),
    presets: presets.map((c) => ({
      id: c.id,
      name: c.name,
      skin: (doc.tones.find((t) => t.id === c.toneId) ?? doc.tones[0]!).id,
      hair: c.hair,
      eyes: c.eyes,
      brows: c.brows ?? c.hair,
      beard: c.beard ?? c.hair,
      // By slot.
      fades: Object.fromEntries(doc.parts.filter((p) => p.fades).map((p) => [p.id, fadeOf(c, p)])),
      picks: Object.fromEntries(doc.parts.map((p) => [p.id, p.many ? wornOf(c, p).map((o) => o.id) : worn(c, p)])),
      // By layer: the colour this preset wears it in, where it isn't the kit's.
      colours: Object.fromEntries(doc.parts.flatMap((p) => p.layers.filter((l) => c.colours?.[l.id]).map((l) => [l.id, c.colours![l.id]!]))),
    })),
  };
  files["kit.json"] = strToU8(JSON.stringify(kit, null, 2));
  download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), "character-kit.zip");
}
