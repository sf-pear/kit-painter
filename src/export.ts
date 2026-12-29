import { zipSync, strToU8 } from "fflate";
import { MATERIALS, OWN_COLOUR, rampOf, type Colours, type Material } from "./paint/ramp";
import type { Painting } from "./paint/painting";
import { EYE_COLOURS, HAIR_COLOURS, pickOf, pictureKey, wornOf, type Doc } from "./kit";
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
uniform float opacity = 0.78;

void fragment() {
	vec4 s = texture(TEXTURE, UV);
	COLOR = vec4(mix(vec3(1.0), s.rgb, s.a * opacity), 1.0);
}
`;
const README = `Kit Painter export

parts/<part>/<option>-<layer>.png   every drawing, grey + see-through, all the same size: stack them at 0,0
ramps/<material>-<colour>.png   256x1 colour ramps
kit.json   every layer back to front (its part, how it is coloured), the parts' options, the skin tones, the characters
kit_ramp.gdshader, kit_ink.gdshader   Godot 4 shaders

In Godot: one Sprite2D (or TextureRect) per layer in kit.json's "stack", in that order, each showing the PNG of
the option picked for its part. Give it a ShaderMaterial with kit_ramp.gdshader, set "ramp" to the ramp for the
layer's material (skin, shadow and lips use the skin colour's ramps; hair and eyes their own; plain uses
plain.png; a layer with its own colour names its ramp in the stack, and a character that wears it in another
colour says so under "colours": use ramps/own-<that colour>.png). A part marked "many" can show several of
its options at once: one sprite per option worn. A "brows" layer uses the hair ramp of the character's "brows" colour and "opacity" to the layer's opacity. A layer whose material is "ink" uses kit_ink.gdshader.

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
        if (painting.has(key)) files[`parts/${safe(p.name)}/${file(o, l, p)}`] = await bytes(await painting.layer(key).png());
      }
    }
  }
  const ramp = async (material: Material, name: string, c: Partial<Colours>) => {
    files[`ramps/${material}-${safe(name)}.png`] = await bytes(await rampPng(rampOf(material, { skin: "#000000", hair: "#000000", eyes: "#000000", ...c })));
  };
  for (const t of doc.tones) for (const m of ["skin", "shadow", "lips"] as const) await ramp(m, t.name, { skin: t.colour });
  const characters = [{ ...doc.character, name: "Current" }, ...doc.saved];
  for (const hair of new Set([...HAIR_COLOURS, ...characters.flatMap((c) => [c.hair, ...(c.brows ? [c.brows] : [])])])) await ramp("hair", hair, { hair });
  for (const eyes of new Set([...EYE_COLOURS, ...characters.map((c) => c.eyes)])) await ramp("eyes", eyes, { eyes });
  for (const l of doc.parts.flatMap((p) => p.layers)) {
    if (l.material === "own") files[`ramps/own-${safe(l.colour ?? OWN_COLOUR)}.png`] = await bytes(await rampPng(rampOf("own", { skin: "", hair: "", eyes: "" }, l.colour)));
  }
  // A character's own colour for a layer (a red top where the kit's is blue) gets its ramp too.
  for (const colour of new Set(characters.flatMap((c) => Object.values(c.colours ?? {})))) files[`ramps/own-${safe(colour)}.png`] = await bytes(await rampPng(rampOf("own", { skin: "", hair: "", eyes: "" }, colour)));
  files["ramps/plain.png"] = await bytes(await rampPng(rampOf("plain", { skin: "", hair: "", eyes: "" })));

  const kit = {
    size: painting.w,
    width: painting.w,
    height: painting.h,
    stack: doc.stack.flatMap((id) => {
      const p = doc.parts.find((x) => x.layers.some((l) => l.id === id));
      const l = p?.layers.find((x) => x.id === id);
      return p && l ? [{ part: p.name, layer: l.name, material: l.material, ...(l.material === "own" ? { colour: l.colour ?? OWN_COLOUR, ramp: `own-${safe(l.colour ?? OWN_COLOUR)}.png` } : {}), opacity: MATERIALS[l.material].opacity, multiply: !!MATERIALS[l.material].multiply }] : [];
    }),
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
