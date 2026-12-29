import { zipSync, strToU8 } from "fflate";
import { DEFAULT_MATERIALS, OWN_COLOUR, isFixed, rampOf, type Material } from "./paint/ramp";
import type { Painting } from "./paint/painting";
import { pngOf } from "./paint/surface";
import { EYE_COLOURS, HAIR_COLOURS, materialOf, pickOf, pictureKey, wornOf, type Doc } from "./kit";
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

void fragment() {
	vec4 s = texture(TEXTURE, UV);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(c, s.a * opacity);
}
`;
const INK_SHADER = `shader_type canvas_item;
render_mode blend_mul;
// Ink on skin (a tattoo): darkens what is under it, so the skin's shading shows through.
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform float opacity = 0.78;

void fragment() {
	vec4 s = texture(TEXTURE, UV);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(mix(vec3(1.0), c, s.a * opacity), 1.0);
}
`;
const README = `Kit Painter export

parts/<part>/<option>-<layer>.png   every drawing, grey + see-through, all the same size: stack them at 0,0
ramps/<material>-<colour>.png   256x1 colour ramps
kit.json   every layer back to front (its part, how it is coloured), the parts' options, the skin tones, the characters
kit_ramp.gdshader, kit_ink.gdshader   Godot 4 shaders

In Godot: one Sprite2D (or TextureRect) per layer in kit.json's "stack", in that order, each showing the PNG of
the option picked for its part. Give it a ShaderMaterial with kit_ramp.gdshader, or kit_ink.gdshader where the
layer says "multiply": true. Set "opacity" to the layer's opacity and "ramp" to its material's ramp. Which one
follows the layer's "source":
  skin          ramps/<material>-<skin tone>.png
  hair, eyes    ramps/<material>-<that colour>.png
  brows         ramps/<material>-<the character's "brows" colour>.png
  own           the ramp named in the stack; a character that wears it in another colour says so under "colours":
                use ramps/<material>-<that colour>.png
  none          ramps/<material>.png
"materials" in kit.json has the steps each ramp was made from. A part marked "many" can show several of its
options at once: one sprite per option worn.

Checked in Godot 4.7 (Forward+ and Compatibility): with the PNGs imported as Godot imports them by default, the
result matches the app except for the faintest edge pixels, which you won't see. For a match to the last pixel,
turn off "Fix Alpha Border" in the PNGs' import settings; keep it on if the sprites are shown scaled. Leave
"HDR 2D" off in the project settings: it changes how the greys are read.
`;

const safe = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

function rampPng(ramp: Uint8Array): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 1;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(ramp), 256, 1), 0, 0);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
}

/** What each material is called in file names: the ones every kit starts with keep their short names. */
function materialFiles(materials: readonly Material[]): (m: Material) => string {
  const names = new Map<string, string>();
  for (const m of [...materials].sort((a, b) => Number(isDefault(b)) - Number(isDefault(a)))) {
    const plain = isDefault(m) ? m.id : safe(materialName(m));
    let name = plain;
    for (let n = 2; [...names.values()].includes(name); n++) name = `${plain}-${n}`;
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
  const file = (o: { name: string }, l: { name: string }, p: { layers: unknown[] }) => (p.layers.length > 1 ? `${safe(o.name)}-${safe(l.name)}.png` : `${safe(o.name)}.png`);
  for (const p of doc.parts) {
    for (const o of p.options) {
      for (const l of p.layers) {
        const key = pictureKey(o, l);
        if (painting.has(key)) files[`parts/${safe(p.name)}/${file(o, l, p)}`] = await bytes(await pngOf(painting.layer(key).baked(doc.levels?.[key])));
      }
    }
  }
  const characters = [{ ...doc.character, name: "Current" }, ...doc.saved];
  const layers = doc.parts.flatMap((p) => p.layers);
  const used = doc.materials.filter((m) => layers.some((l) => l.material === m.id));
  const nameOf = materialFiles(used);
  const ramp = async (m: Material, colour: string, name = colour) => {
    files[`ramps/${nameOf(m)}${name ? `-${safe(name)}` : ""}.png`] = await bytes(await rampPng(rampOf(m, { skin: colour, hair: colour, eyes: colour, brows: colour }, colour)));
  };
  for (const m of used) {
    if (m.source === "skin") for (const t of doc.tones) await ramp(m, t.colour, t.name);
    else if (m.source === "none") await ramp(m, "");
    else for (const colour of coloursFor(doc, m)) await ramp(m, colour);
  }

  const kit = {
    size: painting.w,
    width: painting.w,
    height: painting.h,
    stack: doc.stack.flatMap((id) => {
      const p = doc.parts.find((x) => x.layers.some((l) => l.id === id));
      const l = p?.layers.find((x) => x.id === id);
      if (!p || !l) return [];
      const m = materialOf(doc, l), own = l.colour ?? OWN_COLOUR;
      return [{ part: p.name, layer: l.name, material: nameOf(m), source: m.source, ...(m.source === "own" ? { colour: own, ramp: `${nameOf(m)}-${safe(own)}.png` } : m.source === "none" ? { ramp: `${nameOf(m)}.png` } : {}), opacity: m.opacity, multiply: !!m.multiply }];
    }),
    materials: used.map((m) => ({ name: nameOf(m), title: materialName(m), source: m.source, base: m.base, opacity: m.opacity, multiply: !!m.multiply, steps: m.steps.map((x) => (isFixed(x) ? { at: x.at, colour: x.fixed } : x)) })),
    parts: doc.parts.map((p) => ({
      name: p.name,
      folder: safe(p.name),
      canBeEmpty: !!p.canBeEmpty || !!p.many,
      many: !!p.many,
      options: p.options.map((o) => ({ name: o.name, files: Object.fromEntries(p.layers.map((l) => [l.name, file(o, l, p)])) })),
    })),
    tones: doc.tones.map((t) => ({ name: t.name, colour: t.colour, ramps: safe(t.name) })),
    characters: characters.map((c) => ({
      name: c.name,
      skin: doc.tones.find((t) => t.id === c.toneId)?.name ?? doc.tones[0]!.name,
      hair: c.hair,
      eyes: c.eyes,
      brows: c.brows ?? c.hair,
      // "<part>/<layer>": the colour this character wears it in, where it isn't the kit's.
      colours: Object.fromEntries(doc.parts.flatMap((p) => p.layers.filter((l) => c.colours?.[l.id]).map((l) => [`${p.name}/${l.name}`, c.colours![l.id]!]))),
      picks: Object.fromEntries(doc.parts.map((p) => [p.name, p.many ? wornOf(c, p).map((o) => o.name) : pickOf(c, p)?.name ?? null])),
    })),
  };
  files["kit.json"] = strToU8(JSON.stringify(kit, null, 2));
  download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), "character-kit.zip");
}
