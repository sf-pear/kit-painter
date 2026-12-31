import { usualKit } from "./usual-kit.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, showing, ramp, stepping;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
  showing = await server.ssrLoadModule("/src/showing.ts");
  stepping = await server.ssrLoadModule("/src/stepping.ts");
  ramp = await server.ssrLoadModule("/src/paint/ramp.ts");
});
after(() => server.close());
const copy = (v) => JSON.parse(JSON.stringify(v));

/** A kit with every kind of colour choice, and a preset. */
const made = () => {
  const layers = [["skin", "skin"], ["hair", "hair"], ["brows", "hair"], ["beard", "hair"], ["iris", "eyes"], ["white", "whites"], ["coat", "fabric"], ["trim", "own"], ["ring", "accessories"], ["blush", "blush"]];
  const slot = (id, name, ids) => ({ id, name, layers: layers.filter(([l]) => ids.includes(l)).map(([l, palette]) => ({ id: l, name: l, palette })), options: [{ id: `${id}1`, name: "1" }] });
  const parts = [slot("body", "Body", ["skin", "hair", "brows", "beard", "iris", "white"]), slot("coat", "Coat", ["coat", "trim"]), slot("acc", "Accessories", ["ring"]), slot("make", "Makeup", ["blush"])];
  const more = [{ id: "clothes-123456", name: "Night", colour: "#123456" }, { id: "clothes-654321", name: "Bark", colour: "#654321" }];
  const palettes = ramp.DEFAULT_MATERIALS.map((m) => (m.id === "skin" ? { ...m, colours: [{ id: "a", name: "A", colour: "#c89068" }, { id: "b", name: "B", colour: "#45271b" }] } : m.id === "own" || m.id === "fabric" ? { ...m, colours: [...m.colours, ...more] } : m));
  return kit.readDoc({
    format: kit.FORMAT, name: "Made", width: 64, height: 64, palettes, parts, stack: layers.map(([l]) => l), partId: "coat", layerId: "coat",
    character: { picks: {}, colours: { skin: "b", hair: "hair-9e4324", eyes: "eyes-4b7cb5", coat: "clothes-123456", trim: "clothes-a83840" } },
    saved: [{ id: "s", name: "Sam", picks: {}, colours: { skin: "a", hair: "hair-242026", eyes: "eyes-3c8c5c", coat: "clothes-654321", trim: "clothes-35507f" } }],
  });
};
const rows = (doc, id) => doc.palettes.find((m) => m.id === id).colours;
const hex = (doc, c, axis) => lists.colourOf(doc, c, axis).colour;
test("the sample kit and a kit file open", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8"));
  assert.equal(lists.colourOf(file.doc, file.doc.character, "feature/hair").name, "Auburn");
  assert.deepEqual(kit.readKitFile(JSON.stringify(file)).doc.character.colours, file.doc.character.colours);
});
test("a new kit and the sample have four colours in every palette that has its own", () => {
  const doc = usualKit(kit, 64, 64, ["Face", "Tops", "Makeup", "Accessories"]);
  const own = (d) => d.palettes.filter((m) => m.colours);
  for (const m of own(doc)) assert.equal(m.colours.length, 4, m.id);
  const sample = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
  for (const m of own(sample)) assert.equal(m.colours.length, 4, m.id);
});
test("changing a colour changes everyone who wears it", () => {
  const doc = lists.editColour(made(), "hair", "hair-9e4324", { colour: "#ff0000" });
  assert.equal(hex(doc, doc.character, "hair"), "#ff0000");
  assert.equal(lists.axisOf(doc, doc.parts[0].layers.find((l) => l.id === "brows")), "hair", "the eyebrows are in the same choice");
});
test("a colour remembered for makeup nobody has on isn't worn", () => {
  const doc = made(), blush = doc.parts.find((p) => p.id === "make"), axis = lists.axisOf(doc, blush.layers[0]), list = lists.listFor(doc, axis), id = lists.colourOf(doc, doc.character, axis).id;
  assert.ok(showing.wearersOf(doc, list.id, id) > 0);
  const bare = (c) => ({ ...c, picks: { ...c.picks, make: null } });
  const none = { ...doc, parts: doc.parts.map((p) => (p === blush ? { ...p, canBeEmpty: true } : p)), character: bare(doc.character), saved: doc.saved.map(bare) };
  assert.equal(showing.wearersOf(none, list.id, id), 0);
});
test("deleting a worn colour moves its wearers, and a palette's last colour stays", () => {
  const doc = made();
  assert.equal(showing.wearersOf(doc, "fabric", "clothes-123456"), 1);
  assert.equal(showing.wearersOf(doc, "own", "clothes-35507f"), 1, "the preset's trim");
  const next = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  assert.equal(next.character.colours.hair, "hair-c99b52");
  assert.equal(next.saved[0].colours.hair, doc.saved[0].colours.hair);
  let few = doc;
  for (const c of rows(doc, "hair")) few = lists.withoutColour(few, "hair", c.id, rows(few, "hair").find((x) => x.id !== c.id)?.id ?? c.id);
  assert.equal(rows(few, "hair").length, 1);
  assert.equal(lists.colourOf(few, few.character, "hair").id, rows(few, "hair")[0].id);
});
test("a layer's own palette looks the same, and is then its own", () => {
  const doc = made(), coat = doc.parts[1].layers[0];
  const next = lists.withOwnPalette(doc, coat, "mine", "Coat");
  assert.equal(hex(next, next.character, "coat"), "#123456");
  assert.equal(hex(next, next.saved[0], "coat"), "#654321");
  assert.deepEqual(kit.stackOf(next, next.character, "#c89068").find((x) => x.id.endsWith(":coat")).ramp, kit.stackOf(doc, doc.character, "#c89068").find((x) => x.id.endsWith(":coat")).ramp);
  const red = lists.editColour(next, "mine", next.character.colours.coat, { colour: "#ff0000" });
  assert.equal(hex(red, red.character, "coat"), "#ff0000");
  assert.deepEqual(rows(red, "fabric"), rows(doc, "fabric"));
});
test("a layer coloured by another palette keeps its colour where that one has it too", () => {
  const doc = made(), trim = doc.parts[1].layers[1];
  const next = lists.withLayerPalette(doc, trim, "fabric");
  assert.equal(hex(next, next.character, "trim"), hex(doc, doc.character, "trim"));
  const shared = lists.withLayerPalette(doc, trim, "skin");
  assert.equal(lists.axisOf(shared, shared.parts[1].layers[1]), "skin", "one choice for the whole character");
});
test("undo takes back the change to a palette and nothing done since", () => {
  const doc = made(), gone = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  const since = kit.newPart({ ...gone, name: "Renamed", character: lists.withColour(gone.character, "eyes", "eyes-3c8c5c") }, "Tops");
  const back = stepping.stepTo(since, gone, doc);
  assert.deepEqual(rows(back, "hair"), rows(doc, "hair"));
  assert.deepEqual([back.character.colours.hair, back.character.colours.eyes, back.name, back.parts.length], ["hair-9e4324", "eyes-3c8c5c", "Renamed", doc.parts.length + 1]);
  const redone = stepping.stepTo(back, doc, gone);
  assert.deepEqual([redone.character.colours.hair, redone.palettes], ["hair-c99b52", gone.palettes]);
  const own = lists.withOwnPalette(doc, doc.parts[1].layers[0], "mine", "Coat"), undone = stepping.stepTo(own, own, doc);
  assert.ok(!undone.palettes.some((m) => m.id === "mine") && hex(undone, undone.character, "coat") === "#123456");
});

test("a palette deleted: its layers go back and everyone keeps their colour", () => {
  const doc = made(), coat = doc.parts.flatMap((p) => p.layers).find((l) => l.id === "coat");
  const shown = (d, c, id) => { const l = d.parts.flatMap((p) => p.layers).find((x) => x.id === id), a = lists.axisOf(d, l); return a ? lists.colourOf(d, c, a).colour.toLowerCase() : ""; };
  // A palette of its own for the coat, worn in its third colour, then deleted: the coat is back in Fabric, in that colour.
  const own = lists.withOwnPalette(doc, coat, "mine", "Mine"), third = own.palettes.find((m) => m.id === "mine").colours[2];
  const worn = { ...own, character: lists.withColour(own.character, "coat", third.id) };
  const back = lists.withoutPalette(worn, "mine", "fabric");
  assert.equal(back.palettes.some((m) => m.id === "mine"), false);
  assert.equal(back.parts.flatMap((p) => p.layers).find((l) => l.id === "coat").palette, "fabric");
  assert.equal(shown(back, back.character, "coat"), third.colour.toLowerCase());
  assert.equal(shown(back, back.saved[0], "coat"), shown(worn, worn.saved[0], "coat"));
  const less = lists.withoutPalette(doc, "hair", "skin");
  assert.equal(less.character.colours.hair, undefined);
  assert.equal(lists.withoutPalette(doc, "hair", "hair"), doc);
});
test("a colour moved to another place: nobody looks different, and undone it is back", () => {
  const doc = made(), first = rows(doc, "hair")[0], bare = { ...doc, character: { picks: {}, colours: {} } };
  const next = lists.withColourAt(bare, "hair", rows(doc, "hair")[2].id, 0);
  assert.deepEqual(rows(next, "hair").map((c) => c.id), [2, 0, 1, 3].map((i) => rows(doc, "hair")[i].id));
  assert.equal(lists.colourOf(next, next.character, "hair").id, first.id);
  assert.deepEqual(rows(stepping.stepTo(next, next, bare), "hair"), rows(doc, "hair"));
  assert.equal(lists.withColourAt(doc, "hair", first.id, 0), doc);
});

test("a feature given a palette takes the colour of those linked in it", () => {
  const slot = (id, palette) => ({ id, name: id, palette, layers: [{ id: `${id}-1`, name: "1", palette: "" }], options: [{ id: `${id}-o`, name: "1" }] });
  const start = made(), palettes = [...start.palettes, { ...copy(start.palettes.find((m) => m.id === "own")), id: "old", colours: undefined }];
  const doc = { ...start, palettes, parts: [slot("face", "skin"), slot("ears", "skin"), slot("nose", "old")], saved: [], character: { picks: {}, colours: { face: "b", ears: "b" }, links: [["face", "ears"]] } };
  const next = lists.withFeaturePalette(doc, "nose", "skin");
  assert.equal(lists.colourOf(next, next.character, "nose").id, "b");
  assert.deepEqual(next.character.links, [["face", "ears", "nose"]]);
  // The same palette again changes no links; no palette leaves them.
  const apart = { ...next, character: lists.unlinkColour(next.character, "nose") };
  assert.deepEqual(lists.withFeaturePalette(apart, "nose", "skin").character.links, [["face", "ears"]]);
  assert.deepEqual(lists.withFeaturePalette(next, "nose").character.links, [["face", "ears"]]);
});

test("unused palettes go, and nobody looks different", () => {
  const start = made(), doc = { ...start, parts: start.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === "ring" ? { ...l, keep: true } : l)) })) };
  const next = lists.withoutUnused(doc), ids = next.palettes.map((m) => m.id);
  assert.deepEqual(lists.unusedPalettes(next), []);
  assert.ok(ids.includes("skin") && ids.includes("fabric") && !ids.includes("leather") && !ids.includes("accessories"));
  for (const l of doc.parts.flatMap((p) => p.layers)) if (!l.keep) assert.deepEqual(lists.layerRamp(next, next.character, l), lists.layerRamp(doc, doc.character, l));
  assert.equal(lists.withoutUnused(next), next);
  assert.ok(kit.readDoc(copy(next)));
});

test("layers of a feature given one palette share its colour, whichever is given it first", () => {
  const doc = made(), coat = (d) => d.parts.find((p) => p.id === "coat"), layer = (id) => ({ id, name: id, palette: "" });
  const start = { ...doc, palettes: [...doc.palettes, lists.newPalette("tin", "Tin")], parts: doc.parts.map((p) => (p.id === "coat" ? { ...p, palette: "fabric", layers: [layer("coat"), layer("trim")] } : p)) }, give = (d, i) => lists.withPaletteOn(d, coat(d), coat(d).layers[i], "tin");
  for (const order of [[0, 1], [1, 0]]) {
    const next = order.reduce(give, start);
    assert.deepEqual([coat(next).palette, ...coat(next).layers.map((l) => l.palette)], ["tin", "", ""]);
  }
  assert.deepEqual(coat(give(start, 1)).layers.map((l) => l.palette), ["", "tin"], "one alone has its own");
});
