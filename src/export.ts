import { zipSync, strToU8 } from "fflate";
import { baseAt, blendOf, DEFAULT_MATERIALS, isFixed, isKept, rampOf, type Material, type Shade } from "./paint/ramp";
import type { Painting } from "./paint/painting";
import { pngOf } from "./paint/surface";
import { axesOf, axisOf, colourOf, listFor, type Colour, type ColourList } from "./lists";
import { layersOf, clampBuild, DEFAULT_BUILD_BAND, drawnOnOf, fadeOf, ownLayers, openingOf, materialOf, pickOf, pictureKey, snapOpeningOf, wornOf, type Character, type Doc, type Option, type Part } from "./kit";
import { materialName } from "./copy";
import { download } from "./download";

/**
 * The kit as files a game engine takes: every option as the grey PNG it is kept as, every ramp as a 256×1 texture,
 * and the two small Godot shaders that put them together exactly as the app shows them.
 */
const SHADER = `shader_type canvas_item;
// Shows a grey kit picture through a colour ramp (a 256x1 texture from ramps/).
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform float opacity = 1.0;
// A picture that keeps its own colours: shown as it is, no ramp.
uniform bool keep_colours = false;
// The opening that cuts it (the eyelids' cuts the iris); left unset, nothing is cut.
uniform sampler2D mask : hint_default_white, filter_linear, repeat_disable;
uniform float build = 0.0;
uniform vec2 build_band = vec2(0.6315, 0.8268);

void fragment() {
	vec2 wuv = UV;
	if (abs(build) > 0.0001) {
		float t = smoothstep(build_band.x, build_band.y, UV.y);
		float sx = 1.0 + build * t;
		wuv.x = (UV.x - 0.5) / sx + 0.5;
	}
	if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) {
		COLOR = vec4(0.0);
		return;
	}
	vec4 s = texture(TEXTURE, wuv);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(keep_colours ? s.rgb : c, s.a * opacity * texture(mask, wuv).a);
}
`;
const INK_SHADER = `shader_type canvas_item;
render_mode blend_mul;
// Ink on skin (a tattoo): darkens what is under it, so the skin's shading shows through.
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform float opacity = 0.78;
uniform bool keep_colours = false;
uniform sampler2D mask : hint_default_white, filter_linear, repeat_disable;
uniform float build = 0.0;
uniform vec2 build_band = vec2(0.6315, 0.8268);

void fragment() {
	vec2 wuv = UV;
	if (abs(build) > 0.0001) {
		float t = smoothstep(build_band.x, build_band.y, UV.y);
		float sx = 1.0 + build * t;
		wuv.x = (UV.x - 0.5) / sx + 0.5;
	}
	if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) {
		COLOR = vec4(1.0);
		return;
	}
	vec4 s = texture(TEXTURE, wuv);
	vec3 c = texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	COLOR = vec4(mix(vec3(1.0), keep_colours ? s.rgb : c, s.a * opacity * texture(mask, wuv).a), 1.0);
}
`;
const BLEND_SHADER = `shader_type canvas_item;
// Mixed with what is under it by Overlay, Soft light, Skin ink, or Skin makeup.
// It reads the screen: put a BackBufferCopy (Copy Mode: Viewport) right before every sprite that uses this.
uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_nearest;
uniform sampler2D ramp : filter_linear, repeat_disable;
uniform bool keep_colours = true;
// 0 = overlay, 1 = soft-light, 2 = skin-ink, 3 = skin-makeup
uniform int blend_mode = 0;
uniform float skin_lum = 0.5;
uniform float opacity = 1.0;
uniform sampler2D mask : hint_default_white, filter_linear, repeat_disable;
uniform float build = 0.0;
uniform vec2 build_band = vec2(0.6315, 0.8268);

void fragment() {
	vec2 wuv = UV;
	if (abs(build) > 0.0001) {
		float t = smoothstep(build_band.x, build_band.y, UV.y);
		float sx = 1.0 + build * t;
		wuv.x = (UV.x - 0.5) / sx + 0.5;
	}
	if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) {
		COLOR = vec4(0.0);
		return;
	}
	vec4 s = texture(TEXTURE, wuv);
	vec3 b = textureLod(screen, SCREEN_UV, 0.0).rgb;
	vec3 c = keep_colours ? s.rgb : texture(ramp, vec2((s.r * 255.0 + 0.5) / 256.0, 0.5)).rgb;
	float a = s.a * opacity * texture(mask, wuv).a;
	if (blend_mode >= 2) {
		float a1 = (blend_mode == 2 ? 0.80 : 0.68) * a;
		float a2 = (blend_mode == 2 ? (0.08 + 0.24 * (1.0 - skin_lum)) : (0.14 + 0.28 * (1.0 - skin_lum))) * a;
		float out_a = a1 + a2 - a1 * a2;
		vec3 out_c = out_a > 0.0 ? c * (b * a1 * (1.0 - a2) + a2) / out_a : vec3(0.0);
		COLOR = vec4(out_c, out_a);
	} else {
		vec3 over = mix(1.0 - 2.0 * (1.0 - b) * (1.0 - c), 2.0 * b * c, step(b, vec3(0.5)));
		vec3 soft = mix(2.0 * b * (1.0 - c) + sqrt(b) * (2.0 * c - 1.0), 2.0 * b * c + b * b * (1.0 - 2.0 * c), step(c, vec3(0.5)));
		COLOR = vec4(blend_mode == 1 ? soft : over, a);
	}
}
`;
const README = `Kit Painter export

slots/<slot>/<option>-<layer>.png   every drawing, grey + see-through (in colour where its layer keeps colours), all the same size: stack them at 0,0
ramps/<material>-<colour>.png   256x1 colour ramps
kit.json   the layers back to front, the slots and their options, the colour lists, the presets
kit_ramp.gdshader, kit_ink.gdshader, kit_blend.gdshader   Godot 4 shaders

In kit.json everything has an "id" and a "name". Save ids in your game: they stay the same when something is renamed
in the app. Names are for people, and the files are named after them, so take a file's name from kit.json.
"format" is the number of how kit.json is written. It goes up when that changes.

In Godot: one Sprite2D (or TextureRect) per layer in "stack", in that order, each showing the PNG of the option picked
for its slot: that option's "files", by the layer's id. Give it a ShaderMaterial with the shader for the layer's "blend":
  normal                kit_ramp.gdshader
  multiply              kit_ink.gdshader
  overlay, soft-light,  kit_blend.gdshader, with "blend_mode" set to 0 (overlay), 1 (soft-light), 2 (skin-ink) or
  skin-ink, skin-makeup 3 (skin-makeup), and "skin_lum" set to the skin tone's luminance (0.299*r + 0.587*g + 0.114*b).
                        Put a BackBufferCopy node with its Copy Mode on Viewport right before each of these sprites,
                        or it won't see what is under it
All but normal also change your game's background where such a picture is painted outside the character.
Set "opacity" to the layer's opacity and "ramp" to a ramp of
its material. Which colour it is follows the layer's "source":
  skin, hair, eyes                 the preset's colour of that name
  own                              the preset's "colours", by the layer's id
  none                             it has one look: the material's "ramp"
  keep                             the picture's own colours: set "keep_colours" to true, and no ramp. It has no material
Otherwise that gives a colour's id. The material's "ramps" has the file for each id, and "lists" has every colour there is to
pick from: a layer's "list" says which list is its own.
"materials" also has the steps each ramp was made from, before what was tuned in Materials: only the PNGs have that in them. A slot marked "many" can show several of its options at once: one
sprite per option worn.

A layer with a "clip" is cut by the opening with that id: set "mask" to the opening's PNG of the option worn in its
slot, and set it again whenever that option changes. An opening that isn't in the stack is never shown itself. An option
whose opening has nothing on it (it is missing from the opening's "files") cuts nothing: leave "mask" unset.
A layer with an "exclude" is the other way round: it is hidden where that opening is painted. The shaders here don't do that.
A layer with a "snap" (eyelashes) follows the top edge of the opening with that id. Its PNGs are as they were painted:
right for the option of that opening's slot in "drawnOn". The shaders here don't move them for other eye shapes.
A slot with "fades": true (freckles, ageing) shows as strongly as the preset's "fades" says, 0 to 1: multiply the
layer's opacity by it. A layer with "fades": true (lipstick) has a strength of its own there, by the layer's id; 0 is off.
A layer with "optional": true is a switch the player can turn off; a
preset's "off" lists the layers that are off. A layer with "only" is drawn for those options alone; the others
have no picture for it.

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

/** Where a material's colour comes from, in a word: nowhere, the layer's own choice, or the choice by this id. */
const sourceOf = (m: Material) => (!m.colours?.length ? "none" : m.each ? "own" : m.id);
/** Every list a material's layers take their colour from. */
function listsFor(doc: Doc, m: Material): ColourList[] {
  const layers = doc.parts.flatMap((p) => p.layers).filter((l) => materialOf(doc, l).id === m.id && !l.mask && !l.keep);
  return [...new Map(layers.flatMap((l) => { const axis = axisOf(doc, l); return axis ? [listFor(doc, axis)] : []; }).map((l) => [l.id, l])).values()];
}

/** The ramps a game needs, by file name: one for each colour each material is had in, tuned as the app shows it. */
export function rampsFor(doc: Doc) {
  const layers = doc.parts.flatMap((p) => p.layers).filter((l) => !l.mask);
  const used = [...new Set(layers.filter((l) => !l.keep).map((l) => materialOf(doc, l)))];
  // A material's ramps are named after its colours: two lists can have a "Red", so none twice there.
  const colours = new Map(used.map((m) => { const all = listsFor(doc, m).flatMap((l) => l.colours); return [m.id, { all, name: unique(all, (c) => safe(c.name)) }]; }));
  const nameOf = materialFiles(used, (m) => { const { all, name } = colours.get(m.id)!; return !all.length ? [""] : all.map((c) => `-${name(c)}`); });
  const rampFile = (m: Material, c?: Colour) => `${nameOf(m)}${c ? `-${colours.get(m.id)!.name(c)}` : ""}.png`;
  const ramp = (m: Material, c?: Colour) => rampOf(m, c?.colour ?? "", c?.id);
  const ramps = new Map(used.flatMap((m) => (!colours.get(m.id)!.all.length ? [undefined] : colours.get(m.id)!.all).map((c) => [rampFile(m, c), ramp(m, c)] as const)));
  return { used, colours, rampFile, ramps };
}

export async function exportForGodot(doc: Doc, painting: Painting) {
  const files: Record<string, Uint8Array> = {
    "README.txt": strToU8(README),
    "kit_ramp.gdshader": strToU8(SHADER),
    "kit_ink.gdshader": strToU8(INK_SHADER),
    "kit_blend.gdshader": strToU8(BLEND_SHADER),
  };
  const folder = unique(doc.parts, (p) => safe(p.name));
  // Kept by drawing. The whole name is compared: "A b" on "C" and "A" on "B c" are both a-b-c.
  const file = new Map<string, string>();
  const masking = new Set(doc.parts.flatMap((p) => p.layers.flatMap((l) => [l.clip, l.exclude, l.snap])));
  for (const p of doc.parts) {
    const used = new Set<string>();
    for (const o of p.options) for (const l of layersOf(p, o)) {
      const name = numbered(p.layers.length > 1 ? `${safe(o.name)}-${safe(l.name)}` : safe(o.name), (n) => !used.has(n));
      used.add(name);
      file.set(pictureKey(o, l), `${name}.png`);
    }
  }
  for (const p of doc.parts) {
    for (const o of p.options) {
      for (const l of p.layers) {
        const key = pictureKey(o, l);
        if (painting.has(key)) files[`slots/${folder(p)}/${file.get(key)!}`] = await bytes(await pngOf(painting.layer(key).baked(l.keep && !l.mask ? undefined : doc.levels?.[key])));
      }
    }
  }
  const presets = [{ ...doc.character, id: "current", name: "Current" }, ...doc.saved];
  const { used, colours, rampFile, ramps } = rampsFor(doc);
  for (const [name, ramp] of ramps) files[`ramps/${name}`] = await bytes(await rampPng(ramp));
  const lists = [...new Map(used.flatMap((m) => listsFor(doc, m)).map((l) => [l.id, l])).values()];

  // Everything has an id, which stays the same when it is renamed, and points at other things by theirs.
  const drawnOn = (p: Part, o: Option) => { const id = p.layers.map((l) => drawnOnOf(doc, l, o)?.option.id).find(Boolean); return id ? { drawnOn: id } : {}; };
  const worn = (c: Character, p: Part) => pickOf(c, p)?.id ?? null;
  const kit = {
    format: GAME_FORMAT,
    width: painting.w,
    height: painting.h,
    buildBand: doc.buildBand ?? DEFAULT_BUILD_BAND,
    stack: doc.stack.flatMap((id) => {
      const p = doc.parts.find((x) => x.layers.some((l) => l.id === id));
      const l = p?.layers.find((x) => x.id === id);
      if (!p || !l || l.mask) return [];
      const by = openingOf(doc, l), snapBy = snapOpeningOf(doc, l), m = materialOf(doc, l), axis = axisOf(doc, l);
      return [{
        id: l.id,
        name: l.name,
        slot: p.id,
        ...(isKept(m) ? { source: "keep" } : { material: m.id, source: sourceOf(m) }),
        ...(axis ? { list: listFor(doc, axis).id, axis } : {}),
        opacity: m.opacity,
        blend: blendOf(m),
        ...(by ? { clip: by.layer.id } : {}),
        ...(l.exclude ? { exclude: l.exclude } : {}),
        ...(snapBy ? { snap: snapBy.layer.id } : {}),
        ...(l.warpsWithBuild ? { warpsWithBuild: true } : {}),
        ...(l.makeupMask ? { makeupMask: true } : {}),
        ...(l.fades ? { fades: true } : {}),
        ...(l.optional ? { optional: true } : {}),
        ...(l.only ? { only: l.only } : {}),
      }];
    }),
    // What masks something, by the options it is painted for: masks, and painted layers used as one.
    openings: doc.parts.flatMap((p) => p.layers.filter((l) => l.mask || masking.has(l.id)).map((l) => ({ id: l.id, name: l.name, slot: p.id, files: Object.fromEntries(p.options.filter((o) => painting.has(pictureKey(o, l)) && painting.layer(pictureKey(o, l)).bounds()).map((o) => [o.id, file.get(pictureKey(o, l))!])) }))),
    materials: used.map((m) => ({ id: m.id, name: materialName(m), source: sourceOf(m), ...(!colours.get(m.id)!.all.length ? { ramp: rampFile(m) } : { ramps: Object.fromEntries(colours.get(m.id)!.all.map((c) => [c.id, rampFile(m, c)])) }), base: baseAt(m), opacity: m.opacity, multiply: blendOf(m) === "multiply", steps: m.shades.map(({ id: _id, name: _name, ...x }) => (isFixed(x as Shade) ? { at: x.at, colour: (x as { fixed: string }).fixed } : x)) })),
    slots: doc.parts.map((p) => ({
      id: p.id,
      name: p.name,
      folder: folder(p),
      canBeEmpty: !!p.canBeEmpty || !!p.many,
      many: !!p.many,
      ...(p.group ? { group: p.group } : {}),
      ...(p.fades ? { fades: true } : {}),
      options: p.options.map((o) => ({ id: o.id, name: o.name, ...drawnOn(p, o), files: Object.fromEntries(layersOf(p, o).map((l) => [l.id, file.get(pictureKey(o, l))!])) })),
    })),
    lists: lists.map((l) => ({ id: l.id, name: l.name, colours: l.colours.map((c) => ({ id: c.id, name: c.name, colour: c.colour })) })),
    presets: presets.map((c) => ({
      id: c.id,
      name: c.name,
      // By what the choice is for: a material's id, or a layer's where every layer of its material has its own.
      colours: Object.fromEntries(axesOf(doc).map((axis) => [axis, colourOf(doc, c, axis).id])),
      // By slot, or by layer where a layer fades by itself.
      fades: Object.fromEntries(doc.parts.flatMap((p) => [...(p.fades ? [p] : []), ...ownLayers(p)]).map((x) => [x.id, fadeOf(c, x)])),
      build: c.build ? clampBuild(c.build) : 0,
      off: c.off ?? [],
      picks: Object.fromEntries(doc.parts.map((p) => [p.id, p.many ? wornOf(c, p).map((o) => o.id) : worn(c, p)])),
    })),
  };
  files["kit.json"] = strToU8(JSON.stringify(kit, null, 2));
  download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), "character-kit.zip");
}
