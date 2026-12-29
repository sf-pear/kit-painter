/**
 * The kit as finished pictures for places that can't colour greys themselves: coloured PNGs by folder, the same
 * named for a Ren'Py layeredimage, and folders for Picrew. Every drawing in every colour it is needed in.
 */
import { strToU8, zipSync } from "fflate";
import { pngOf } from "./paint/surface";
import type { Painting } from "./paint/painting";
import { materialOf, wearingOnly, wornOf, type Character, type Doc, type Layer, type Part } from "./kit";
import { bytes, canvasOf, coloured, drawingOf, fileNames, flat, shadeNow, shadesOf, stacked, tinted, type Shade } from "./bake";
import { download } from "./App";

type Files = Record<string, Uint8Array>;
const zipped = (files: Files, name: string) => download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), name);
const kitName = (doc: Doc) => fileNames([doc.name || "character kit"], "-")[0]!;
const png = async (doc: Doc, painting: Painting, key: string, l: Layer, colour: string) =>
  bytes(await pngOf(canvasOf(coloured(doc, painting, key, materialOf(doc, l), colour, true))));
/** A list of names by the thing named. */
const naming = <T extends { id: string; name: string }>(list: readonly T[], by: string) => {
  const names = fileNames(list.map((x) => x.name), by);
  return (x: T) => names[list.findIndex((y) => y.id === x.id)]!;
};

/** Coloured PNGs: a folder per part, a file per option, layer and colour. */
export async function exportPngs(doc: Doc, painting: Painting) {
  const files: Files = {}, partName = naming(doc.parts, "-");
  for (const p of doc.parts) {
    const optionName = naming(p.options, "-"), layerName = naming(p.layers, "-");
    for (const o of p.options) for (const l of p.layers) {
      const key = drawingOf(painting, o, l);
      if (!key) continue;
      const shades: (Shade | undefined)[] = shadesOf(doc, l);
      for (const s of shades.length ? shades : [undefined]) {
        const name = [optionName(o), ...(p.layers.length > 1 ? [layerName(l)] : []), ...(s ? [s.name.replace(/_/g, "-")] : [])].join("_");
        files[`${partName(p)}/${name}.png`] = await png(doc, painting, key, l, s?.colour ?? "");
      }
    }
  }
  files["README.txt"] = strToU8(`Coloured pictures from Kit Painter

<part>/<option>_<layer>_<colour>.png   the layer is left out where the part has only one, the colour where it never changes
Every picture is ${painting.w} x ${painting.h}: stack them at 0,0 with nothing moved.
${stacked(doc).some(({ layer }) => tinted(doc, layer)) ? "Set the ones marked Multiply below to that blend mode: they darken what is under them in a colour.\n" : ""}
Order, back to front:
${stacked(doc).map(({ part, layer }) => `  ${partName(part)}${part.layers.length > 1 ? ` (${naming(part.layers, "-")(layer)})` : ""}${tinted(doc, layer) ? "   Multiply" : ""}`).join("\n")}
`);
  zipped(files, `${kitName(doc)}-png.zip`);
}

/** Where a layer's colour comes from, told apart: layers that share it change together. */
const axisOf = (doc: Doc, l: Layer) => { const { source } = materialOf(doc, l); return source === "none" ? undefined : source === "own" ? `own:${l.id}` : source; };
/** The option names of a part without the part's own words ("Hair 1" is "1"), as they are said after it. */
function shortOptions(p: Part): string[] {
  const own = p.name.trim().toLowerCase();
  return fileNames(p.options.map((o) => { const name = o.name.trim(); return name.toLowerCase().startsWith(`${own} `) ? name.slice(own.length + 1) : name; }), "_");
}

/** Words Ren'Py keeps for itself in an image's name. */
const KEPT = new Set(["at", "as", "behind", "onlayer", "with", "zorder"]);
/** Files named <name>_<group>_<attribute>, and the layeredimage that finds them. */
export async function exportRenpy(doc: Doc, painting: Painting) {
  const files: Files = {};
  // One word without underscores each, so no group's files can look like another's ("face" and "face lines").
  let tag = fileNames([doc.name || "character"], "")[0]!;
  if (/^\d/.test(tag) || KEPT.has(tag)) tag = `kit${tag}`;
  /** A group for the layers of a part that change colour together. A layer with one look goes with the first of them. */
  const groups: { part: Part; axis: string | undefined; layers: Layer[]; name: string }[] = doc.parts.flatMap((part) => {
    const axes = [...new Set(part.layers.map((l) => axisOf(doc, l)).filter((a) => a !== undefined))];
    return (axes.length ? axes : [undefined]).map((axis, i) => ({
      part, axis, layers: part.layers.filter((l) => axisOf(doc, l) === axis || (i === 0 && axisOf(doc, l) === undefined)), name: i ? `${part.name} ${part.layers.find((l) => axisOf(doc, l) === axis)!.name}` : part.name,
    }));
  });
  const groupNames = fileNames(groups.map((g) => g.name), "");
  /** What each option of a group is called in each colour, kept apart: "1" in "very light" and "1 very" in "light" aren't one. */
  const attributes = groups.map((g) => {
    const used = new Set<string>(), leader = g.layers.find((l) => axisOf(doc, l) !== undefined), options = shortOptions(g.part);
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
    const options = shortOptions(part), worn = wornOf(doc.character, part);
    const leader = g.layers.find((l) => axisOf(doc, l) === g.axis && g.axis !== undefined);
    const shades: (Shade | undefined)[] = leader ? shadesOf(doc, leader) : [undefined], now = leader && shadeNow(doc, leader);
    const oneLook = axisOf(doc, layer) === undefined && g.axis !== undefined;
    const base = [tag, group, ...(variant ? [variant] : [])].join("_");
    const found: { attribute: string; image: string; worn: boolean }[] = [];
    for (const [i, o] of part.options.entries()) {
      const key = drawingOf(painting, o, layer);
      if (!key) continue;
      if (oneLook) files[`images/${tag}/${base}_${options[i]}.png`] = await png(doc, painting, key, layer, "");
      for (const s of shades) {
        const attribute = attributes[at]![i]!.get(s?.name)!, image = `${base}_${oneLook ? options[i] : attribute}`;
        if (!oneLook) files[`images/${tag}/${image}.png`] = await png(doc, painting, key, layer, s?.colour ?? "");
        found.push({ attribute, image, worn: worn.some((w) => w.id === o.id) && (!s || s.name === now?.name) });
      }
    }
    if (!found.length) continue;
    all.push(...found.map((f) => `${group}_${f.attribute}`));
    lines.push("");
    // Darkens in a colour, which only Ren'Py's own Multiply shows right.
    const blend = tinted(doc, layer) ? 'blend "multiply"' : undefined, inside = blend ? [`            ${blend}`] : [];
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
  files[`${tag}.rpy`] = strToU8(`# From Kit Painter. Put this file and the images folder in your project's game folder.
#
#   show ${tag}                     the character as it was in the app
#   show ${tag} ${names.at(-1) ?? "..."}     one thing changed
#   show ${tag} -${names.at(-1) ?? "..."}    one thing taken off
#
# An attribute is <part>_<option>_<colour>. For another skin tone, change every part that shows skin.

layeredimage ${tag}:${lines.length ? lines.join("\n") : "\n    pass"}

# Every attribute:
${names.map((n) => `#   ${n}`).join("\n")}
`);
  zipped(files, `${kitName(doc)}-renpy.zip`);
}

/** Picrew's canvases, square and tall, and twice their size, which it advises. */
const PICREW = [[600, 600], [540, 960]] as const;
/** The character on the canvas, in one of the colours a part is had in. */
function inShade(doc: Doc, leader: Layer, s: Shade): Character {
  const c = doc.character;
  switch (materialOf(doc, leader).source) {
    case "skin": return { ...c, toneId: doc.tones[shadesOf(doc, leader).findIndex((x) => x.name === s.name)]!.id };
    case "hair": return { ...c, hair: s.colour, brows: c.brows ?? c.hair };
    case "eyes": return { ...c, eyes: s.colour };
    case "brows": return { ...c, brows: s.colour };
    default: return { ...c, colours: { ...c.colours, [leader.id]: s.colour } };
  }
}
/** Folders by part, layer and colour, files by item number: what Picrew's bulk upload takes one colour of one layer at a time. */
export async function exportPicrew(doc: Doc, painting: Painting) {
  const files: Files = {}, W = painting.w, H = painting.h;
  const [pw, ph] = Math.abs(W / H - 1) < Math.abs(W / H - 540 / 960) ? PICREW[0] : PICREW[1];
  const twice = Math.max(W / pw, H / ph) >= 1.2 ? 2 : 1, w = pw * twice, h = ph * twice, k = Math.min(w / W, h / H);
  const partNames = fileNames(doc.parts.map((p) => p.name), "-");
  const list: string[] = [];
  for (const [i, p] of doc.parts.entries()) {
    const folder = `${String(i + 1).padStart(2, "0")}-${partNames[i]}`, layerName = naming(p.layers, "-");
    const leader = p.layers.find((l) => axisOf(doc, l) !== undefined), shades: (Shade | undefined)[] = leader ? shadesOf(doc, leader) : [undefined];
    list.push("", folder, ...p.options.map((o, n) => `  ${n + 1}  ${o.name}`));
    for (const l of p.layers) for (const [n, o] of p.options.entries()) {
      const key = drawingOf(painting, o, l);
      if (!key) continue;
      // Picrew only lays pictures on top: one that darkens in a colour is made for what the character has under it.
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
          ctx.drawImage(canvasOf(coloured(doc, painting, key, materialOf(doc, l), (follows ? s : shadeNow(doc, l))?.colour ?? "", true, mixes ? flat(doc, painting, on, l) : undefined)), (w - W * k) / 2, (h - H * k) / 2, W * k, H * k);
          same = await bytes(await pngOf(c));
        }
        files[`${folder}/${layerName(l)}/${s?.name ?? "one-colour"}/${n + 1}.png`] = same;
      }
    }
  }
  files["README.txt"] = strToU8(`Pictures for Picrew, from Kit Painter

<part>/<layer>/<colour>/<item number>.png   every picture ${w} x ${h}, for a ${pw} x ${ph} canvas

For each part, make the items, layers and colours in Picrew first. Then in Bulk upload pick a layer and a colour
and drop the pictures of that folder. A layer that never changes colour is repeated under every colour.

${stacked(doc).some(({ layer }) => tinted(doc, layer)) ? "Layers marked * darken what is under them in a colour, which Picrew can't do. Their pictures are mixed for the character\nas it was in the app, so over another skin tone or other parts they do not match the app.\n\n" : ""}Layers, back to front:
${stacked(doc).map(({ part, layer }) => `  ${partNames[doc.parts.indexOf(part)]} / ${naming(part.layers, "-")(layer)}${tinted(doc, layer) ? " *" : ""}`).join("\n")}

Item numbers:${list.join("\n")}
`);
  zipped(files, `${kitName(doc)}-picrew.zip`);
}
