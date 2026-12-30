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

/** A kit with every kind of colour choice, and a preset. */
const made = () => {
  const layers = [["skin", "skin"], ["hair", "hair"], ["brows", "brows"], ["beard", "beard"], ["iris", "eyes"], ["white", "whites"], ["coat", "fabric"], ["trim", "own"], ["ring", "metal", "accessories"], ["blush", "own", "makeup"]];
  const slot = (id, name, ids) => ({ id, name, layers: layers.filter(([l]) => ids.includes(l)).map(([l, material, list]) => ({ id: l, name: l, material, ...(list ? { list } : {}) })), options: [{ id: `${id}1`, name: "1" }] });
  const parts = [slot("body", "Body", ["skin", "hair", "brows", "beard", "iris", "white"]), slot("coat", "Coat", ["coat", "trim"]), slot("acc", "Accessories", ["ring"]), slot("make", "Makeup", ["blush"])];
  return kit.readDoc({
    format: kit.FORMAT, name: "Made", width: 64, height: 64, tones: [{ id: "a", name: "A", colour: "#c89068" }, { id: "b", name: "B", colour: "#45271b" }], lists: lists.withList(lists.startLists(), "makeup").map((l) => (l.id === "clothes" ? { ...l, colours: [...l.colours, { id: "clothes-123456", name: "Night", colour: "#123456" }, { id: "clothes-654321", name: "Bark", colour: "#654321" }] } : l)), parts, stack: layers.map(([l]) => l), partId: "coat", layerId: "coat",
    character: { picks: {}, toneId: "b", hair: "hair-9e4324", eyes: "eyes-4b7cb5", colours: { coat: "clothes-123456", trim: "clothes-a83840" } },
    saved: [{ id: "s", name: "Sam", picks: {}, toneId: "a", hair: "hair-242026", eyes: "eyes-3c8c5c", brows: "hair-4a3022", colours: { coat: "clothes-654321", trim: "clothes-35507f" } }],
  });
};
test("the starter kit and a kit file open", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8"));
  assert.equal(lists.colourOf(file.doc, file.doc.character, "hair").name, "Auburn");
  assert.equal(kit.readKitFile(JSON.stringify(file)).doc.character.hair, file.doc.character.hair);
});
test("a new kit and the starter have four colours in every list", () => {
  const doc = kit.newKit(64, 64, ["Face", "Tops", "Makeup", "Accessories"]);
  for (const l of [{ colours: doc.tones }, ...doc.lists]) assert.equal(l.colours.length, 4);
  assert.ok(doc.lists.some((l) => l.id === "makeup") && !kit.newKit(64, 64, ["Face"]).lists.some((l) => l.id === "makeup"));
  assert.equal(new Set(doc.lists.flatMap((l) => l.colours.map((c) => c.id))).size, doc.lists.length * 4);
  const starter = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8")).doc;
  assert.deepEqual([starter.tones, ...starter.lists.map((l) => l.colours)].map((l) => l.length), Array(9).fill(4));
});
test("changing a colour changes everyone who wears it", () => {
  const doc = lists.editColour(made(), "hair", "hair-9e4324", { colour: "#ff0000" });
  assert.equal(lists.colourOf(doc, doc.character, "hair").colour, "#ff0000");
  assert.equal(lists.colourOf(doc, doc.character, "brows").colour, "#ff0000");
});
test("eyebrows and a beard are locked to the hair, or let go in the colour they had", () => {
  const doc = made(), c = { ...doc.character, brows: undefined, beard: undefined }, look = (x) => lists.coloursOf(doc, x);
  const free = lists.withLock(c, "brows", false);
  assert.deepEqual(look(free), look(c), "nothing looks different");
  const dyed = lists.withPicked(free, "hair", "hair-242026");
  assert.deepEqual([look(dyed).hair, look(dyed).brows, look(dyed).beard], ["#242026", look(c).hair, "#242026"]);
  assert.equal(look(lists.withLock(dyed, "brows", true)).brows, "#242026");
  const byBeard = lists.withPicked(free, "beard", "hair-c99b52");
  assert.deepEqual([byBeard.hair, byBeard.beard, byBeard.brows], ["hair-c99b52", undefined, free.brows], "locked: the hair changes with it");
  assert.equal(lists.withPicked(free, "brows", "hair-c99b52").hair, c.hair);
});
test("deleting a worn colour moves its wearers, and a list's last colour stays", () => {
  const doc = made();
  assert.equal(lists.wearersOf(doc, "clothes", "clothes-123456"), 1);
  assert.equal(lists.wearersOf(doc, "clothes", "clothes-35507f"), 1, "the preset's trim");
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
  const doc = made(), coat = doc.parts[1].layers[0];
  const next = lists.withOwnList(doc, coat, "mine", "Coat");
  assert.equal(lists.colourOf(next, next.character, "coat").colour, "#123456");
  assert.equal(lists.colourOf(next, next.saved[0], "coat").colour, "#654321");
  const red = lists.editColour(next, "mine", next.character.colours.coat, { colour: "#ff0000" });
  assert.equal(lists.colourOf(red, red.character, "coat").colour, "#ff0000");
  assert.deepEqual(red.lists.find((l) => l.id === "clothes"), doc.lists.find((l) => l.id === "clothes"));
});
test("undo takes back the change to a list and nothing done since", () => {
  const doc = made(), gone = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  const since = kit.newPart({ ...gone, name: "Renamed", character: { ...gone.character, eyes: "eyes-4b7cb5" } }, "Tops");
  const back = lists.steppedBack(since, gone, doc);
  assert.deepEqual(back.lists.find((l) => l.id === "hair"), doc.lists.find((l) => l.id === "hair"));
  assert.deepEqual([back.character.hair, back.character.eyes, back.name, back.parts.length], ["hair-9e4324", "eyes-4b7cb5", "Renamed", doc.parts.length + 1]);
  const redone = lists.steppedBack(back, doc, gone);
  assert.deepEqual([redone.character.hair, redone.lists], ["hair-c99b52", gone.lists]);
  const own = lists.withOwnList(doc, doc.parts[1].layers[0], "mine", "Coat"), undone = lists.steppedBack(own, own, doc);
  assert.ok(!undone.lists.some((l) => l.id === "mine") && lists.colourOf(undone, undone.character, "coat").colour === "#123456");
});
