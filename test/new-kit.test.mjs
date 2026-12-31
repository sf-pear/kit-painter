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
const plan = (over) => ({ name: "Mine", width: 512, height: 512, categories: [{ name: "Head", features: ["Face", "Mouth"] }, { name: "Eyes", features: ["Eyelids", "Iris"] }, { name: "Tails", features: ["Fox tail"] }], palettes: [], uses: {}, ...over });
const named = (doc, name) => doc.parts.find((p) => p.name === name);

test("a planned kit has its categories and features in the order asked, and reads back the same", () => {
  const doc = kit.plannedKit(plan());
  assert.deepEqual(kit.buildGroups(doc).map((g) => [g.name, g.parts.map((p) => p.name)]), [["Head", ["Face", "Mouth"]], ["Eyes", ["Eyelids", "Iris"]], ["Tails", ["Fox tail"]]]);
  assert.deepEqual([...doc.stack].sort(), doc.parts.flatMap((p) => p.layers.map((l) => l.id)).sort());
  assert.equal(doc.palettes.length, 0);
  const back = kit.readDoc(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(back.parts.map((p) => p.name), doc.parts.map((p) => p.name));
  assert.deepEqual(back.stack, doc.stack);
});

test("the eyelids still cut the iris, and a feature brings no second palette", () => {
  const doc = kit.plannedKit(plan()), cut = named(doc, "Eyelids").layers.find((l) => l.mask);
  assert.equal(named(doc, "Iris").layers[0].clip, cut.id);
  assert.equal(named(doc, "Mouth").layers.length, 1);
});

test("features given a palette use it and share its colour; the others are grey", () => {
  const skin = kit.offeredPalette("Face"), doc = kit.plannedKit(plan({ palettes: [skin], uses: { Face: skin.id, Mouth: skin.id } }));
  const face = named(doc, "Face"), mouth = named(doc, "Mouth");
  assert.deepEqual([face.palette, mouth.palette, named(doc, "Iris").palette], [skin.id, skin.id, undefined]);
  const second = skin.colours[1].id, as = lists.withPicked(doc, doc.character, lists.featureAxis(doc, face), second);
  assert.equal(lists.colourOf(doc, as, lists.featureAxis(doc, mouth)).id, second);
  assert.equal(lists.materialOf(doc, named(doc, "Iris").layers[0]).id, "");
});

test("everything offered can be made, each name once", () => {
  const all = kit.OFFERED.flatMap((c) => c.features);
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((n) => kit.USUAL_PARTS.some((u) => u.name === n)));
  assert.equal(kit.plannedKit(plan({ categories: kit.OFFERED })).parts.length, all.length);
});

test("giving a feature or a layer an opacity hides nothing, whatever was left on the character", () => {
  const made = kit.plannedKit(plan()), mouth = named(made, "Mouth"), lips = mouth.layers[0];
  const doc = { ...made, character: { ...made.character, fades: { [mouth.id]: 0 } } };
  for (const id of [mouth.id, lips.id]) {
    const on = kit.withFading({ ...doc, character: id === lips.id ? made.character : doc.character }, id, true), its = named(on, "Mouth");
    assert.equal(kit.layerFade(on.character, its, its.layers[0]), 1);
  }
  assert.equal(kit.backAt(mouth, mouth.id), 1);
});

test("with no lipstick on, none of its colours is the one worn; it comes on at half", () => {
  const made = kit.withFading(kit.plannedKit(plan({ palettes: [kit.offeredPalette("Face")], uses: { Mouth: "skin" } })), "none", false), mouth = named(made, "Mouth"), lips = mouth.layers[0], axis = lists.featureAxis(made, mouth);
  const doc = kit.withFading(made, lips.id, true);
  assert.equal(kit.nothingIn(doc, doc.character, axis), false);
  assert.equal(kit.nothingIn(doc, kit.withFades(doc.character, [lips.id], 0), axis), true);
  assert.equal(kit.backAt(named(doc, "Mouth"), lips.id), 0.5);
});

test("a mouth at nothing still shows, on every character; what can be left off doesn't", () => {
  const made = kit.plannedKit(plan()), mouth = { ...named(made, "Mouth"), fades: true }, none = { picks: {}, fades: { [mouth.id]: 0 } };
  assert.equal(kit.layerFade(none, mouth, mouth.layers[0]), 1);
  assert.equal(kit.layerFade({ picks: {}, fades: { [mouth.id]: 0.4 } }, mouth, mouth.layers[0]), 0.4);
  for (const off of [{ canBeEmpty: true }, { many: true }]) assert.equal(kit.fadeOf(none, { ...mouth, ...off }), 0);
});

test("a mouth at nothing isn't kept when a kit is read; a lipstick at nothing is", () => {
  const made = kit.plannedKit(plan()), mouth = named(made, "Mouth"), lips = mouth.layers[0].id;
  const on = kit.withFading(kit.withFading(made, mouth.id, true), lips, true);
  const read = kit.readDoc(JSON.parse(JSON.stringify({ ...on, character: { ...on.character, fades: { [mouth.id]: 0, [lips]: 0 } } })));
  assert.deepEqual(read.character.fades, { [lips]: 0 });
});
