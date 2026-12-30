/**
 * The kit as finished pictures for places that can't colour greys themselves: coloured PNGs by folder, the same
 * named for a Ren'Py layeredimage, and folders for Picrew. Every drawing in every colour it is needed in.
 */
import { strToU8, zipSync } from "fflate";
import { pngOf } from "./paint/surface";
import { blendOf } from "./paint/ramp";
import type { Blend } from "./paint/blend";
import type { Painting } from "./paint/painting";
import { materialOf, wearingOnly, wornOf, type Character, openingOf, type Doc, type Layer, type Part } from "./kit";
import { axisOf, withColour } from "./lists";
import { bytes, canvasOf, coloured, cutNow, cutsOf, drawnLayers, drawingOf, fadedFor, fileNames, flat, shadeNow, shadesOf, stacked, tinted, type Cut, type Shade } from "./bake";
import { download } from "./App";

/** The blend a layer needs from the program that shows it, if it needs one. */
const needs = (doc: Doc, layer: Layer): Exclude<Blend, "normal"> | undefined => { const b = blendOf(materialOf(doc, layer)); return b !== "normal" && tinted(doc, layer) ? b : undefined; };
const BLEND_NAMES: Record<Exclude<Blend, "normal">, string> = { multiply: "Multiply", overlay: "Overlay", "soft-light": "Soft light", "skin-ink": "Multiply (skin-aware)", "skin-makeup": "Makeup (skin-aware)" };

type Files = Record<string, Uint8Array>;
const zipped = (files: Files, name: string) => download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), name);
const kitName = (doc: Doc) => fileNames([doc.name || "character kit"], "-")[0]!;
/** A picture still to be made. */
type Job = { key: string; layer: Layer; colour: string; cut: string | undefined };
/** An export worked out but not made: its pictures by file name, and its texts. Counting them costs nothing. */
export type Plan = { name: string; pictures: Map<string, Job>; texts: Record<string, string> };
export async function make(doc: Doc, painting: Painting, plan: Plan) {
  const files: Files = {};
  for (const [name, { key, layer, colour, cut }] of plan.pictures) files[name] = await bytes(await pngOf(canvasOf(coloured(doc, painting, key, materialOf(doc, layer), colour, true, undefined, cut))));
  for (const [name, text] of Object.entries(plan.texts)) files[name] = strToU8(text);
  zipped(files, plan.name);
}
/** A list of names by the thing named. */
const naming = <T extends { id: string; name: string }>(list: readonly T[], by: string) => {
  const names = fileNames(list.map((x) => x.name), by);
  return (x: T) => names[list.findIndex((y) => y.id === x.id)]!;
};

/** Coloured PNGs: a folder per part, a file per option, layer and colour. */
export function planPngs(doc: Doc, painting: Painting): Plan {
  const pictures: Plan["pictures"] = new Map(), partName = naming(doc.parts, "-");
  for (const p of doc.parts) {
    const layers = drawnLayers(p), optionName = naming(p.options, "-"), layerName = naming(layers, "-");
    for (const o of p.options) for (const l of layers) {
      const key = drawingOf(painting, o, l);
      if (!key) continue;
      const shades: (Shade | undefined)[] = shadesOf(doc, l);
      for (const cut of cutsOf(doc, painting, l)) for (const s of shades.length ? shades : [undefined]) {
        const name = [optionName(o), ...(layers.length > 1 ? [layerName(l)] : []), ...(cut.name ? [cut.name.replace(/_/g, "-")] : []), ...(s ? [s.name.replace(/_/g, "-")] : [])].join("_");
        pictures.set(`${partName(p)}/${name}.png`, { key, layer: l, colour: s?.colour ?? "", cut: cut.key });
      }
    }
  }
  const text = `Coloured pictures from Kit Painter

<slot>/<option>_<layer>_<colour>.png   the layer is left out where the slot has only one, the colour where it never changes
Every picture is ${painting.w} x ${painting.h}: stack them at 0,0 with nothing moved.
${cutNotes(doc, partName)}${stacked(doc).some(({ layer }) => tinted(doc, layer)) ? "Set the ones marked with a blend mode below to that mode: they are mixed with what is under them.\n" : ""}
Order, back to front:
${stacked(doc).map(({ part, layer }) => `  ${partName(part)}${drawnLayers(part).length > 1 ? ` (${naming(drawnLayers(part), "-")(layer)})` : ""}${needs(doc, layer) ? `   ${BLEND_NAMES[needs(doc, layer)!]}` : ""}`).join("\n")}
`;
  return { name: `${kitName(doc)}-png.zip`, pictures, texts: { "README.txt": text } };
}

/** What the README says about pictures cut to fit an opening, if there are any. */
function cutNotes(doc: Doc, name: (p: Part) => string): string {
  const by = new Map<Part, Set<Part>>();
  for (const { part, layer } of stacked(doc)) { const o = openingOf(doc, layer); if (o) by.set(o.part, (by.get(o.part) ?? new Set()).add(part)); }
  return [...by].map(([o, parts]) => `${[...parts].map(name).join(", ")}: cut to fit each option of ${name(o)}, which the name says before the colour. Use the ones made for the option you show.\n`).join("");
}

/** The option names of a part without the part's own words ("Hair 1" is "1"), as they are said after it. */
function shortOptions(p: Part): string[] {
  const own = p.name.trim().toLowerCase();
  return fileNames(p.options.map((o) => { const name = o.name.trim(); return name.toLowerCase().startsWith(`${own} `) ? name.slice(own.length + 1) : name; }), "_");
}

/** Words Ren'Py keeps for itself in an image's name. */
const KEPT = new Set(["at", "as", "behind", "onlayer", "with", "zorder"]);
/** Files named <name>_<group>_<attribute>, and the layeredimage that finds them. */
export function planRenpy(doc: Doc, painting: Painting): Plan {
  const pictures: Plan["pictures"] = new Map();
  // One word without underscores each, so no group's files can look like another's ("face" and "face lines").
  let tag = fileNames([doc.name || "character"], "")[0]!;
  if (/^\d/.test(tag) || KEPT.has(tag)) tag = `kit${tag}`;
  /** A group for the layers of a part that change colour together. A layer with one look goes with the first of them. */
  const groups: { part: Part; axis: string | undefined; layers: Layer[]; name: string }[] = doc.parts.filter((p) => drawnLayers(p).length).flatMap((part) => {
    const axes = [...new Set(drawnLayers(part).map((l) => axisOf(doc, l)).filter((a) => a !== undefined))];
    return (axes.length ? axes : [undefined]).map((axis, i) => ({
      part, axis, layers: drawnLayers(part).filter((l) => axisOf(doc, l) === axis || (i === 0 && axisOf(doc, l) === undefined)), name: i ? `${part.name} ${drawnLayers(part).find((l) => axisOf(doc, l) === axis)!.name}` : part.name,
    }));
  });
  const groupNames = fileNames(groups.map((g) => g.name), "");
  /** Each option of a part, once for every way its layers are cut. */
  const looksOf = (part: Part): { o: Part["options"][number]; cut: Cut; name: string }[] => {
    const cutLayer = drawnLayers(part).find((l) => l.clip), cuts = cutLayer ? cutsOf(doc, painting, cutLayer) : [{} as Cut], names = shortOptions(part);
    const looks = part.options.flatMap((o, i) => cuts.map((cut) => ({ o, cut, name: cut.name ? `${names[i]!}_${cut.name}` : names[i]! })));
    const once = cuts.length > 1 ? fileNames(looks.map((l) => l.name), "_") : looks.map((l) => l.name);
    return looks.map((l, i) => ({ ...l, name: once[i]! }));
  };
  /** What each option of a group is called in each colour, kept apart: "1" in "very light" and "1 very" in "light" aren't one. */
  const attributes = groups.map((g) => {
    const used = new Set<string>(), leader = g.layers.find((l) => axisOf(doc, l) !== undefined), options = looksOf(g.part).map((l) => l.name);
    const shades = leader ? shadesOf(doc, leader).map((s) => s.name) : [undefined];
    return options.map((o) => new Map(shades.map((s) => {
      const plain = s === undefined ? o : `${o}_${s}`;
      let one = plain;
      for (let n = 2; used.has(one); n++) one = `${plain}_${n}`;
      used.add(one);
      return [s, one];
    })));
  });
  const lines: string[] = [], all: string[] = [];
  for (const { part, layer } of stacked(doc)) {
    const at = groups.findIndex((g) => g.part.id === part.id && g.layers.some((l) => l.id === layer.id)), g = groups[at]!, group = groupNames[at]!;
    const variant = g.layers.length > 1 ? fileNames(g.layers.map((l) => l.name), "")[g.layers.findIndex((l) => l.id === layer.id)] : undefined;
    const looks = looksOf(part), worn = wornOf(doc.character, part), opening = openingOf(doc, drawnLayers(part).find((l) => l.clip) ?? layer), shape = opening && wornOf(doc.character, opening.part).at(-1);
    const leader = g.layers.find((l) => axisOf(doc, l) === g.axis && g.axis !== undefined);
    const shades: (Shade | undefined)[] = leader ? shadesOf(doc, leader) : [undefined], now = leader && shadeNow(doc, leader);
    const oneLook = axisOf(doc, layer) === undefined && g.axis !== undefined;
    const base = [tag, group, ...(variant ? [variant] : [])].join("_");
    const found: { attribute: string; image: string; worn: boolean }[] = [];
    for (const [i, { o, cut, name }] of looks.entries()) {
      const key = drawingOf(painting, o, layer), by = layer.clip ? cut.key : undefined;
      if (!key) continue;
      if (oneLook) pictures.set(`images/${tag}/${base}_${name}.png`, { key, layer, colour: "", cut: by });
      for (const s of shades) {
        const attribute = attributes[at]![i]!.get(s?.name)!, image = `${base}_${oneLook ? name : attribute}`;
        if (!oneLook) pictures.set(`images/${tag}/${image}.png`, { key, layer, colour: s?.colour ?? "", cut: by });
        found.push({ attribute, image, worn: worn.some((w) => w.id === o.id) && (!cut.option || cut.option.id === shape?.id) && (!s || s.name === now?.name) });
      }
    }
    if (!found.length) continue;
    all.push(...found.map((f) => `${group}_${f.attribute}`));
    lines.push("");
    // Darkens in a colour, which only Ren'Py's own Multiply shows right. It has no Overlay or Soft light.
    const blend = needs(doc, layer) === "multiply" ? 'blend "multiply"' : undefined, inside = blend ? [`            ${blend}`] : [];
    if (part.many) {
      // Several at once: attributes outside any group don't take each other's place.
      for (const f of found) lines.push(`    attribute ${group}_${f.attribute}${f.worn ? " default" : ""}:`, `        "${f.image}"`, ...(blend ? [`        ${blend}`] : []));
    } else if (oneLook) {
      // The same picture for every colour of the layer it goes with.
      lines.push(`    group ${group} prefix ${group}:`);
      for (const f of found) lines.push(`        attribute ${f.attribute}${f.worn ? " default" : ""}:`, `            "${f.image}"`, ...inside);
    } else {
      const on = found.find((f) => f.worn);
      lines.push(`    group ${group} auto${variant ? ` variant ${variant}` : ""} prefix ${group}${on || blend ? `:` : ""}`);
      if (blend) lines.push(`        ${blend}`);
      if (on) lines.push(`        attribute ${on.attribute} default`);
    }
  }
  const names = [...new Set(all)];
  const text = `# From Kit Painter. Put this file and the images folder in your project's game folder.
#
#   show ${tag}                     the character as it was in the app
#   show ${tag} ${names.at(-1) ?? "..."}     one thing changed
#   show ${tag} -${names.at(-1) ?? "..."}    one thing taken off
#
# An attribute is <slot>_<option>_<colour>. For another skin tone, change every slot that shows skin.
${stacked(doc).some(({ layer }) => openingOf(doc, layer)) ? "# Slots cut to fit another (an iris to the eyelids) say which option of it in their name: change them along with it.\n" : ""}
${stacked(doc).filter(({ layer }) => ["overlay", "soft-light"].includes(needs(doc, layer) ?? "")).map(({ part, layer }) => `# ${part.name} (${layer.name}) is ${BLEND_NAMES[needs(doc, layer)!]} in the app. Ren'Py has no such blend, so it is simply laid on top here.\n`).join("")}layeredimage ${tag}:${lines.length ? lines.join("\n") : "\n    pass"}

# Every attribute:
${names.map((n) => `#   ${n}`).join("\n")}
`;
  return { name: `${kitName(doc)}-renpy.zip`, pictures, texts: { [`${tag}.rpy`]: text } };
}

/** Picrew's canvases, square and tall, and twice their size, which it advises. */
const PICREW = [[600, 600], [540, 960]] as const;
/** The character on the canvas, in one of the colours a part is had in. Hair leaves the eyebrows and beard as they are. */
const inShade = (doc: Doc, leader: Layer, s: Shade): Character => {
  const c = doc.character, axis = axisOf(doc, leader)!;
  return withColour(axis === "hair" ? { ...c, brows: c.brows ?? c.hair, beard: c.beard ?? c.hair } : c, axis, s.id);
};
/** Folders by part, layer and colour, files by item number: what Picrew's bulk upload takes one colour of one layer at a time. */
export async function exportPicrew(doc: Doc, painting: Painting) {
  const files: Files = {}, W = painting.w, H = painting.h;
  const [pw, ph] = Math.abs(W / H - 1) < Math.abs(W / H - 540 / 960) ? PICREW[0] : PICREW[1];
  const twice = Math.max(W / pw, H / ph) >= 1.2 ? 2 : 1, w = pw * twice, h = ph * twice, k = Math.min(w / W, h / H);
  const parts = doc.parts.filter((p) => drawnLayers(p).length), partNames = fileNames(parts.map((p) => p.name), "-");
  const list: string[] = [];
  for (const [i, p] of parts.entries()) {
    const layers = drawnLayers(p), folder = `${String(i + 1).padStart(2, "0")}-${partNames[i]}`, layerName = naming(layers, "-");
    const leader = layers.find((l) => axisOf(doc, l) !== undefined), shades: (Shade | undefined)[] = leader ? shadesOf(doc, leader) : [undefined];
    list.push("", folder, ...p.options.map((o, n) => `  ${n + 1}  ${o.name}`));
    for (const l of layers) for (const [n, o] of p.options.entries()) {
      const key = drawingOf(painting, o, l);
      if (!key) continue;
      // Picrew only lays pictures on top: one that is mixed is made for what the character has under it.
      const mixes = tinted(doc, l);
      const follows = !!leader && axisOf(doc, l) === axisOf(doc, leader);
      let same: Uint8Array | undefined;
      for (const s of shades) {
        // A layer that doesn't change with the part's colours is still wanted under each of them.
        if (follows || mixes || !same) {
          const on = wearingOnly(s && leader ? inShade(doc, leader, s) : doc.character, p, o.id);
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(canvasOf(coloured(doc, painting, key, fadedFor(doc, p, l, doc.character), (follows ? s : shadeNow(doc, l))?.colour ?? "", true, mixes ? flat(doc, painting, on, l) : undefined, cutNow(doc, painting, doc.character, l))), (w - W * k) / 2, (h - H * k) / 2, W * k, H * k);
          same = await bytes(await pngOf(c));
        }
        files[`${folder}/${layerName(l)}/${s?.name ?? "one-colour"}/${n + 1}.png`] = same;
      }
    }
  }
  files["README.txt"] = strToU8(`Pictures for Picrew, from Kit Painter

<slot>/<layer>/<colour>/<item number>.png   every picture ${w} x ${h}, for a ${pw} x ${ph} canvas

For each slot, make the items, layers and colours in Picrew first. Then in Bulk upload pick a layer and a colour
and drop the pictures of that folder. A layer that never changes colour is repeated under every colour.

${stacked(doc).some(({ layer }) => tinted(doc, layer)) ? "Layers marked * are mixed with what is under them, which Picrew can't do. Their pictures are mixed for the character\nas it was in the app, so over another skin tone or other options they do not match the app.\n\n" : ""}${stacked(doc).some(({ layer }) => openingOf(doc, layer)) ? "Pictures can't cut each other in Picrew: what the eyelids cut is cut for the ones the character had in the app.\n\n" : ""}Layers, back to front:
${stacked(doc).map(({ part, layer }) => `  ${partNames[parts.indexOf(part)]} / ${naming(drawnLayers(part), "-")(layer)}${tinted(doc, layer) ? " *" : ""}`).join("\n")}

Item numbers:${list.join("\n")}
`);
  zipped(files, `${kitName(doc)}-picrew.zip`);
}
