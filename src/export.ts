import { zipSync, strToU8 } from "fflate";
import { MATERIALS, rampOf, type Colours, type Material } from "./paint/ramp";
import type { Painting } from "./paint/painting";
import { EYE_COLOURS, HAIR_COLOURS, type Doc } from "./kit";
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

parts/<part>/<option>.png   every drawing, grey + see-through, all the same size: stack them at 0,0
ramps/<material>-<colour>.png   256x1 colour ramps
kit.json   the parts back to front, how each is coloured, its options, the skin tones and the looks
kit_ramp.gdshader, kit_ink.gdshader   Godot 4 shaders

In Godot: one Sprite2D (or TextureRect) per part, back to front, each showing the picked option's PNG.
Give it a ShaderMaterial with kit_ramp.gdshader, set "ramp" to the ramp for the part's material
(skin, shadow and lips use the skin colour's ramps; hair and eyes their own; plain uses plain.png)
and "opacity" to the part's opacity from kit.json. A part whose material is "ink" uses kit_ink.gdshader.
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
  for (const p of doc.parts) {
    for (const o of p.options) {
      if (painting.has(o.id)) files[`parts/${safe(p.name)}/${safe(o.name)}.png`] = await bytes(await painting.layer(o.id).png());
    }
  }
  const ramp = async (material: Material, name: string, c: Partial<Colours>) => {
    files[`ramps/${material}-${safe(name)}.png`] = await bytes(await rampPng(rampOf(material, { skin: "#000000", hair: "#000000", eyes: "#000000", ...c })));
  };
  for (const t of doc.tones) for (const m of ["skin", "shadow", "lips"] as const) await ramp(m, t.name, { skin: t.colour });
  for (const hair of new Set([...HAIR_COLOURS, ...doc.looks.map((l) => l.hair)])) await ramp("hair", hair, { hair });
  for (const eyes of new Set([...EYE_COLOURS, ...doc.looks.map((l) => l.eyes)])) await ramp("eyes", eyes, { eyes });
  files["ramps/plain.png"] = await bytes(await rampPng(rampOf("plain", { skin: "", hair: "", eyes: "" })));

  const kit = {
    size: painting.w,
    parts: doc.parts.map((p) => ({
      name: p.name,
      folder: safe(p.name),
      material: p.material,
      opacity: MATERIALS[p.material].opacity,
      multiply: !!MATERIALS[p.material].multiply,
      canBeEmpty: !!p.canBeEmpty,
      options: p.options.map((o) => ({ name: o.name, file: `${safe(o.name)}.png` })),
    })),
    tones: doc.tones.map((t) => ({ name: t.name, colour: t.colour, ramps: safe(t.name) })),
    looks: doc.looks.map((l) => ({
      hair: l.hair,
      eyes: l.eyes,
      picks: Object.fromEntries(doc.parts.map((p) => [p.name, l.picks[p.id] === null ? null : (p.options.find((o) => o.id === l.picks[p.id]) ?? p.options[0])?.name ?? null])),
    })),
  };
  files["kit.json"] = strToU8(JSON.stringify(kit, null, 2));
  download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), "character-kit.zip");
}
