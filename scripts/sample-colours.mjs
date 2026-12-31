/** The sample starts with two linked groups. Unlinking never changes its palettes. */
export function sampleColours(doc) {
  const groups = { skin: ["body", "ears", "face", "age", "nose", "mouth", "eyes"], hair: ["hair", "brows", "beard"] };
  doc.character.links = [];
  for (const [palette, ids] of Object.entries(groups)) {
    const group = [];
    for (const id of ids) {
      const p = doc.parts.find((x) => x.id === id);
      if (!p) continue;
      p.palette = palette;
      // A layer in another palette (lipstick on a mouth) stays in it.
      for (const layer of p.layers) if (!layer.mask && layer.palette === palette) layer.palette = "";
      const key = doc.palettes.some((m) => m.id === id) ? "feature/" + id : id;
      group.push(key);
      doc.character.colours[key] = doc.character.colours[palette];
    }
    doc.character.links.push(group);
    delete doc.character.colours[palette];
  }
}
