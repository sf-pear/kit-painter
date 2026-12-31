import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
});
after(() => server.close());

test("a fresh option has one surface, and parts can straddle another feature", () => {
  let doc = kit.blankKit(512, 512, "Quartz");
  const first = doc.parts[0], wavy = first.options[0], locks = first.layers[0];
  assert.equal(doc.palettes.length, 0);
  doc = kit.newPart(doc, "Tile", { name: "Tile", palette: "", many: false, canBeEmpty: false });
  const tile = doc.parts[1].layers[0];
  doc = kit.withNewLayer({ ...doc, layerId: locks.id }, first.id, "detail", "Detail", wavy.id);
  doc = kit.withNewLayer({ ...doc, layerId: "detail" }, first.id, "volume", "Volume", wavy.id, true);
  assert.deepEqual(doc.stack, [locks.id, "detail", "volume", tile.id]);
  doc = { ...doc, stack: ["volume", tile.id, locks.id, "detail"], layerId: "detail" };
  assert.equal(kit.charactersOf(doc), 1);
  doc = kit.withBlankOption(doc, first.id, { id: "cap", name: "Cap" });
  const feature = doc.parts[0];
  assert.equal(kit.layersOf(feature, feature.options[1]).length, 1);
  assert.equal(kit.artworkLayer(doc, feature, feature.options[1]).id, doc.layerId);
  assert.equal(kit.layersOf(feature, wavy).length, 3);
  assert.ok(kit.pictureKeys(doc).includes(kit.pictureKey(wavy, locks)));
  assert.equal(kit.charactersOf(doc), 2);
  assert.deepEqual(kit.readDoc(JSON.parse(JSON.stringify(doc))).stack, doc.stack);
});

test("Orchard shares the selected ramp per character, including when a feature is absent", () => {
  let doc = kit.blankKit(512, 512, "Quartz");
  for (const name of ["Tile", "Spark"]) doc = kit.newPart(doc, name, { name, palette: "", many: false, canBeEmpty: false });
  const [a, b, c] = doc.parts;
  const orchard = lists.newPalette("orchard", "Orchard");
  const plum = orchard.colours[0];
  const pear = { ...structuredClone(plum), name: "Pear", id: "pear", colour: "#88aa33" };
  pear.ramp.shades.push({ id: "extra", at: 0.9, fixed: "#ffff88" }, { id: "dark", at: 0.1, fixed: "#112200" });
  pear.ramp.shades.sort((x, y) => x.at - y.at);
  doc = { ...doc, palettes: [{ ...orchard, colours: [plum, pear] }] };
  for (const p of [a, b, c]) doc = lists.withFeaturePalette(doc, p.id, orchard.id);
  // Sharing a palette is sharing its colour; here each starts with its own.
  for (const p of [a, b, c]) doc = { ...doc, character: lists.unlinkColour(doc.character, p.id) };
  doc = {...doc, parts:doc.parts.map(p => p.id===a.id ? {...p,canBeEmpty:true} : p)};
  const A = kit.withPick(doc.character, a.id, null);
  const B = lists.withPicked(doc, lists.linkColour(doc,A,b.id,a.id), a.id, pear.id);
  assert.equal(lists.colourOf(doc,B,b.id).id,pear.id);
  const unlinked = lists.unlinkColour(B,b.id);
  assert.equal(lists.colourOf(doc,lists.withPicked(doc,unlinked,a.id,plum.id),b.id).id,pear.id);
  assert.equal(lists.colourOf(doc,lists.withPicked(doc,B,b.id,plum.id),a.id).id,plum.id);
  doc = kit.readDoc(JSON.parse(JSON.stringify({...doc,character:B})));
  assert.deepEqual(doc.character.links,B.links);
  assert.equal(kit.randomCharacter(doc).links.length,1);
  const show = (character, feature) => lists.layerRamp(doc, character, feature.layers[0]);
  assert.deepEqual(show(B, a), show(B, b));
  assert.notDeepEqual(show(A, b), show(B, b));
  assert.deepEqual(show(A, c), show(B, c));
  assert.equal(kit.stackOf(doc, B, "#808080").length, 2);
  const before = show(B, b);
  doc = kit.readDoc(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(show(B, b), before);
  assert.equal(doc.palettes[0].colours[1].ramp.shades.length, 5);
});
