import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, ramp;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
  ramp = await server.ssrLoadModule("/src/paint/ramp.ts");
});
after(() => server.close());
const copy = (v) => JSON.parse(JSON.stringify(v));

/** A kit as it was stored before there were lists. */
const old = () => {
  const layers = [["skin", "skin"], ["hair", "hair"], ["brows", "brows"], ["beard", "beard"], ["iris", "eyes"], ["white", "whites", "#ece6e0"], ["coat", "fabric", "#123456"], ["trim", "own"], ["ring", "metal", "#c9803a"], ["blush", "own", "#A83840"]];
  const slot = (id, name, ids) => ({ id, name, layers: layers.filter(([l]) => ids.includes(l)).map(([l, material, colour]) => ({ id: l, name: l, material, ...(colour ? { colour } : {}) })), options: [{ id: `${id}1`, name: "1" }] });
  const parts = [slot("body", "Body", ["skin", "hair", "brows", "beard", "iris", "white"]), slot("coat", "Coat", ["coat", "trim"]), slot("acc", "Accessories", ["ring"]), slot("make", "Makeup", ["blush"])];
  return {
    name: "Old", width: 64, height: 64, tones: [{ id: "a", name: "A", colour: "#c89068" }, { id: "b", name: "B", colour: "#45271b" }], parts, stack: layers.map(([l]) => l), partId: "coat", layerId: "coat", compare: "colour:hair",
    character: { picks: {}, toneId: "b", hair: "#9E4324", eyes: "#010203", colours: { trim: "#00ff00" } },
    saved: [{ id: "s", name: "Sam", picks: {}, toneId: "a", hair: "#242026", eyes: "#3c8c5c", brows: "#abcdef", colours: { coat: "#654321" } }],
  };
};
/** The ramps each layer was shown through before, from the colours as they were stored. */
const before2 = (d, c) => d.parts.flatMap((p) => p.layers.map((l) => [l.id, [...ramp.rampOf(ramp.readMaterials().find((m) => m.id === l.material), { skin: d.tones.find((t) => t.id === c.toneId).colour, hair: c.hair, eyes: c.eyes, brows: c.brows, beard: c.beard }, c.colours?.[l.id] ?? l.colour)]]));

test("a kit from before lists looks the same, and gets the same ids every time", () => {
  const was = old(), doc = kit.readDoc(copy(was));
  assert.deepEqual(kit.readDoc(copy(was)), doc);
  for (const [a, b] of [[was.character, doc.character], [was.saved[0], doc.saved[0]]]) {
    const now = Object.fromEntries(doc.parts.flatMap((p) => p.layers.map((l) => [l.id, [...lists.layerRamp(doc, b, l)]])));
    for (const [id, r] of before2(was, a)) assert.deepEqual(now[id], r, id);
  }
  const names = (axis) => lists.listFor(doc, axis).colours.map((c) => c.colour);
  assert.ok(names("hair").includes("#abcdef") && names("hair").length === 9);
  assert.ok(names("coat").includes("#123456") && names("coat").includes("#654321") && names("coat").includes("#00ff00"));
  assert.deepEqual([lists.listFor(doc, "ring").id, lists.listFor(doc, "blush").id, lists.listFor(doc, "white").id], ["accessories", "makeup", "eyeball"]);
  assert.equal(doc.character.brows, undefined);
  assert.ok(!JSON.stringify(doc.parts).includes("#"), "no colours left on the layers");
  assert.deepEqual(kit.readDoc(copy(doc)), kit.readDoc(copy(kit.readDoc(copy(doc)))), "opening it again changes nothing");
});
test("the starter kit and a kit file still open", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8"));
  assert.equal(lists.colourOf(file.doc, file.doc.character, "hair").name, "Auburn");
  assert.equal(kit.readKitFile(JSON.stringify(file)).doc.character.hair, file.doc.character.hair);
});
test("a new kit has three colours in every list", () => {
  const doc = kit.newKit(64, 64, ["Face", "Tops", "Makeup", "Accessories"]);
  for (const l of [{ colours: doc.tones }, ...doc.lists]) assert.equal(l.colours.length, 3);
  assert.ok(doc.lists.some((l) => l.id === "makeup") && !kit.newKit(64, 64, ["Face"]).lists.some((l) => l.id === "makeup"));
  assert.equal(new Set(doc.lists.flatMap((l) => l.colours.map((c) => c.id))).size, doc.lists.length * 3);
});
test("changing a colour changes everyone who wears it", () => {
  const doc = lists.editColour(kit.readDoc(old()), "hair", "hair-9e4324", { colour: "#ff0000" });
  assert.equal(lists.colourOf(doc, doc.character, "hair").colour, "#ff0000");
  assert.equal(lists.colourOf(doc, doc.character, "brows").colour, "#ff0000");
});
test("deleting a worn colour moves its wearers, and a list's last colour stays", () => {
  const doc = kit.readDoc(old());
  assert.equal(lists.wearersOf(doc, "clothes", "clothes-123456"), 1);
  assert.equal(lists.wearersOf(doc, "clothes", "clothes-b9a063"), 1, "the trim nobody gave a colour");
  const next = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  assert.equal(next.character.hair, "hair-c99b52");
  assert.equal(next.character.brows, undefined, "still matching the hair");
  assert.equal(next.saved[0].hair, doc.saved[0].hair);
  let few = doc;
  for (const c of doc.lists[0].colours) few = lists.withoutColour(few, "hair", c.id, few.lists[0].colours.find((x) => x.id !== c.id)?.id ?? c.id);
  assert.equal(few.lists[0].colours.length, 1);
  assert.equal(lists.colourOf(few, few.character, "hair").id, few.lists[0].colours[0].id);
});
test("a layer's own list looks the same, and is then its own", () => {
  const doc = kit.readDoc(old()), coat = doc.parts[1].layers[0];
  const next = lists.withOwnList(doc, coat, "mine", "Coat");
  assert.equal(lists.colourOf(next, next.character, "coat").colour, "#123456");
  assert.equal(lists.colourOf(next, next.saved[0], "coat").colour, "#654321");
  const red = lists.editColour(next, "mine", next.character.colours.coat, { colour: "#ff0000" });
  assert.equal(lists.colourOf(red, red.character, "coat").colour, "#ff0000");
  assert.deepEqual(red.lists.find((l) => l.id === "clothes"), doc.lists.find((l) => l.id === "clothes"));
});
test("undo takes back the change to a list and nothing done since", () => {
  const doc = kit.readDoc(old()), gone = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  const since = kit.newPart({ ...gone, name: "Renamed", character: { ...gone.character, eyes: "eyes-4b7cb5" } }, "Tops");
  const back = lists.steppedBack(since, gone, doc);
  assert.deepEqual(back.lists.find((l) => l.id === "hair"), doc.lists.find((l) => l.id === "hair"));
  assert.deepEqual([back.character.hair, back.character.eyes, back.name, back.parts.length], ["hair-9e4324", "eyes-4b7cb5", "Renamed", doc.parts.length + 1]);
  const redone = lists.steppedBack(back, doc, gone);
  assert.deepEqual([redone.character.hair, redone.lists], ["hair-c99b52", gone.lists]);
  const own = lists.withOwnList(doc, doc.parts[1].layers[0], "mine", "Coat"), undone = lists.steppedBack(own, own, doc);
  assert.ok(!undone.lists.some((l) => l.id === "mine") && lists.colourOf(undone, undone.character, "coat").colour === "#123456");
});
