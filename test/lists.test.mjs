import { usualKit } from "./usual-kit.mjs";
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
  const layers = [["skin", "skin"], ["hair", "hair"], ["brows", "brows"], ["beard", "beard"], ["iris", "eyes"], ["white", "whites"], ["coat", "fabric"], ["trim", "own"], ["ring", "accessories"], ["blush", "makeup"]];
  const slot = (id, name, ids) => ({ id, name, layers: layers.filter(([l]) => ids.includes(l)).map(([l, palette]) => ({ id: l, name: l, palette })), options: [{ id: `${id}1`, name: "1" }] });
  const parts = [slot("body", "Body", ["skin", "hair", "brows", "beard", "iris", "white"]), slot("coat", "Coat", ["coat", "trim"]), slot("acc", "Accessories", ["ring"]), slot("make", "Makeup", ["blush"])];
  const more = [{ id: "clothes-123456", name: "Night", colour: "#123456" }, { id: "clothes-654321", name: "Bark", colour: "#654321" }];
  const palettes = ramp.DEFAULT_MATERIALS.map((m) => (m.id === "skin" ? { ...m, colours: [{ id: "a", name: "A", colour: "#c89068" }, { id: "b", name: "B", colour: "#45271b" }] } : m.id === "own" || m.id === "fabric" ? { ...m, colours: [...m.colours, ...more] } : m));
  return kit.readDoc({
    format: kit.FORMAT, name: "Made", width: 64, height: 64, palettes, parts, stack: layers.map(([l]) => l), partId: "coat", layerId: "coat",
    character: { picks: {}, colours: { skin: "b", hair: "hair-9e4324", eyes: "eyes-4b7cb5", coat: "clothes-123456", trim: "clothes-a83840" } },
    saved: [{ id: "s", name: "Sam", picks: {}, colours: { skin: "a", hair: "hair-242026", eyes: "eyes-3c8c5c", brows: "hair-4a3022", coat: "clothes-654321", trim: "clothes-35507f" } }],
  });
};
const rows = (doc, id) => doc.palettes.find((m) => m.id === id).colours;
const hex = (doc, c, axis) => lists.colourOf(doc, c, axis).colour;
test("the sample kit and a kit file open", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8"));
  assert.equal(lists.colourOf(file.doc, file.doc.character, "hair").name, "Auburn");
  assert.deepEqual(kit.readKitFile(JSON.stringify(file)).doc.character.colours, file.doc.character.colours);
});
test("a new kit and the sample have four colours in every palette that has its own", () => {
  const doc = usualKit(kit, 64, 64, ["Face", "Tops", "Makeup", "Accessories"]);
  const own = (d) => d.palettes.filter((m) => m.colours);
  for (const m of own(doc)) assert.equal(m.colours.length, 4, m.id);
  for (const m of doc.palettes) assert.ok(!m.follows || lists.rowsOf(doc, m)?.colours.length === 4, m.id);
  const sample = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
  for (const m of own(sample)) assert.equal(m.colours.length, 4, m.id);
});
test("changing a colour changes everyone who wears it", () => {
  const doc = lists.editColour(made(), "hair", "hair-9e4324", { colour: "#ff0000" });
  assert.equal(hex(doc, doc.character, "hair"), "#ff0000");
  assert.equal(hex(doc, doc.character, "brows"), "#ff0000");
});
test("what follows another palette is locked to it, or let go in the colour it had", () => {
  const doc = made(), c = doc.character, look = (x) => ["hair", "brows", "beard"].map((a) => hex(doc, x, a));
  assert.ok(lists.isLocked(doc, c, "brows") && lists.isLocked(doc, c, "beard") && !lists.canLock(doc, "hair"));
  const free = lists.withLock(doc, c, "brows", false);
  assert.deepEqual(look(free), look(c), "nothing looks different");
  const dyed = lists.withPicked(doc, free, "hair", "hair-242026");
  assert.deepEqual(look(dyed), ["#242026", look(c)[0], "#242026"]);
  assert.equal(look(lists.withLock(doc, dyed, "brows", true))[1], "#242026");
  const byBeard = lists.withPicked(doc, free, "beard", "hair-c99b52");
  assert.deepEqual([byBeard.colours.hair, byBeard.colours.beard, byBeard.colours.brows], ["hair-c99b52", undefined, free.colours.brows], "locked: the hair changes with it");
  assert.equal(lists.withPicked(doc, free, "brows", "hair-c99b52").colours.hair, c.colours.hair);
  assert.equal(lists.withOnly(doc, c, "hair", "hair-242026").colours.brows, c.colours.hair, "for the hair alone, what was locked to it stays as it looked");
});
test("deleting a worn colour moves its wearers, and a palette's last colour stays", () => {
  const doc = made();
  assert.equal(lists.wearersOf(doc, "fabric", "clothes-123456"), 1);
  assert.equal(lists.wearersOf(doc, "own", "clothes-35507f"), 1, "the preset's trim");
  const next = lists.withoutColour(doc, "hair", "hair-9e4324", "hair-c99b52");
  assert.equal(next.character.colours.hair, "hair-c99b52");
  assert.equal(next.character.colours.brows, undefined, "still matching the hair");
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
  const back = lists.steppedBack(since, gone, doc);
  assert.deepEqual(rows(back, "hair"), rows(doc, "hair"));
  assert.deepEqual([back.character.colours.hair, back.character.colours.eyes, back.name, back.parts.length], ["hair-9e4324", "eyes-3c8c5c", "Renamed", doc.parts.length + 1]);
  const redone = lists.steppedBack(back, doc, gone);
  assert.deepEqual([redone.character.colours.hair, redone.palettes], ["hair-c99b52", gone.palettes]);
  const own = lists.withOwnPalette(doc, doc.parts[1].layers[0], "mine", "Coat"), undone = lists.steppedBack(own, own, doc);
  assert.ok(!undone.palettes.some((m) => m.id === "mine") && hex(undone, undone.character, "coat") === "#123456");
});

test("a palette set to follow another loses its colours, and characters keep theirs where the other has it", () => {
  const doc = made(), sam = doc.saved[0];
  // Fabric gets Hair's colours: the coat was in colours Hair has not, so it has no choice left and goes with the first.
  const next = lists.withColoursFrom(doc, "fabric", "hair");
  const fabric = next.palettes.find((m) => m.id === "fabric");
  assert.equal(fabric.follows, "hair");
  assert.equal(fabric.colours, undefined);
  assert.equal(next.character.colours.coat, undefined);
  assert.equal(hex(next, next.character, "coat"), rows(next, "hair")[0].colour);
  // Eyebrows that had a colour of their own keep it when they get their own colours, and are no longer locked.
  const own = lists.withColoursFrom(doc, "brows", "own");
  assert.equal(lists.coloursFrom(own.palettes.find((m) => m.id === "brows")), "own");
  assert.equal(hex(own, own.saved[0], "brows"), hex(doc, sam, "brows"));
  assert.equal(hex(own, own.character, "brows"), hex(doc, doc.character, "hair"));
  assert.equal(lists.canLock(own, "brows"), false);
  // And back: the one whose eyebrows are as the hair is locked again, the other keeps its own.
  const back = lists.withColoursFrom(own, "brows", "hair");
  assert.equal(lists.isLocked(back, back.character, "brows"), true);
  assert.equal(lists.isLocked(back, back.saved[0], "brows"), false);
  assert.equal(hex(back, back.saved[0], "brows"), hex(doc, sam, "brows"));
  // One look: no colours, and no choices left behind.
  const none = lists.withColoursFrom(doc, "hair", "none");
  assert.equal(lists.coloursFrom(none.palettes.find((m) => m.id === "hair")), "none");
  assert.equal(none.character.colours.hair, undefined);
  // Itself, or one with no colours of its own, can't be followed.
  assert.equal(lists.withColoursFrom(doc, "hair", "hair"), doc);
  assert.equal(lists.withColoursFrom(doc, "hair", "brows"), doc);
});

test("one colour for the whole character, or one a layer: nobody changes colour", () => {
  const doc = made();
  const each = lists.withEach(doc, "hair", true);
  assert.equal(lists.axisOf(each, each.parts[0].layers.find((l) => l.id === "hair")), "hair");
  assert.equal(each.character.colours.hair, "hair-9e4324");
  // Fabric has one layer here, the coat: its colour becomes the whole character's.
  const whole = lists.withEach(doc, "fabric", false);
  assert.equal(whole.palettes.find((m) => m.id === "fabric").each, undefined);
  assert.equal(whole.character.colours.fabric, "clothes-123456");
  assert.equal(whole.character.colours.coat, undefined);
  assert.equal(hex(whole, whole.saved[0], "fabric"), "#654321");
  assert.equal(lists.withEach(whole, "fabric", true).character.colours.coat, "clothes-123456");
  assert.equal(lists.withEach(doc, "fabric", true), doc);
});
test("a palette deleted: its layers go back, everyone keeps their colour, and what followed it keeps its own", () => {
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
  // Hair deleted while the brows follow it: they keep the hair colours as their own, and show what they did.
  const was = shown(doc, doc.character, "brows"), less = lists.withoutPalette(doc, "hair", "skin");
  assert.equal(shown(less, less.character, "brows"), was);
  assert.equal(less.palettes.find((m) => m.id === "brows").follows, undefined);
  assert.equal(less.character.colours.hair, undefined);
  assert.equal(lists.withoutPalette(doc, "hair", "hair"), doc);
});
test("a palette that took another's colours gets back the ones its kind starts with", () => {
  const doc = made();
  const start = doc.palettes.find((m) => m.id === "hair").colours.map((c) => c.colour);
  const lost = lists.withColoursFrom(doc, "hair", "lipstick"), back = lists.withOwnColours(lost, "hair");
  const hair = back.palettes.find((m) => m.id === "hair");
  assert.deepEqual(hair.colours.map((c) => c.colour), start);
  assert.equal(hair.follows, undefined);
  assert.ok(hair.colours.some((c) => c.id === lists.colourOf(back, back.character, "hair").id));
});
test("a colour moved to another place: nobody looks different, and undone it is back", () => {
  const doc = made(), first = rows(doc, "hair")[0], bare = { ...doc, character: { picks: {}, colours: {} } };
  const next = lists.withColourAt(bare, "hair", rows(doc, "hair")[2].id, 0);
  assert.deepEqual(rows(next, "hair").map((c) => c.id), [2, 0, 1, 3].map((i) => rows(doc, "hair")[i].id));
  assert.equal(lists.colourOf(next, next.character, "hair").id, first.id);
  assert.equal(lists.colourOf(next, next.character, "brows").id, first.id);
  assert.equal(lists.isLocked(next, next.character, "brows"), true, "the eyebrows still go with the hair");
  assert.deepEqual(rows(lists.steppedBack(next, next, bare), "hair"), rows(doc, "hair"));
  assert.equal(lists.withColourAt(doc, "hair", first.id, 0), doc);
});
test("a palette can follow the one whose id is own", () => {
  const next = lists.withColoursFrom(made(), "hair", { follows: "own" }), hair = next.palettes.find((m) => m.id === "hair");
  assert.equal(hair.follows, "own");
  assert.equal(hair.colours, undefined);
  assert.ok(lists.withOwnColours(next, "hair").palettes.find((m) => m.id === "hair").colours.length);
});
