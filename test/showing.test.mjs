import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, showing, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  showing = await server.ssrLoadModule("/src/showing.ts");
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());
const id = (name) => doc.parts.find((p) => p.name === name).id;
const at = (name) => { const p = doc.parts.find((x) => x.name === name); return { ...doc, partId: p.id, layerId: p.layers.at(-1).id }; };
/** The slots that show, by name. */
const seen = (d, s) => { const off = showing.unseenOf(d, s); return d.parts.filter((p) => !off.has(p.id)).map((p) => p.name).sort(); };
const BASE = ["Body", "Ears", "Face"];
const again = (d) => kit.readDoc(JSON.parse(JSON.stringify(d)));

test("the starter and a new kit come with Face, Body and Ears in Base, listed last", () => {
  for (const d of [doc, kit.newKit(768, 768, kit.USUAL_PARTS.map((u) => u.name))]) {
    assert.deepEqual(d.parts.filter((p) => kit.isBase(d, p)).map((p) => p.name).sort(), BASE);
    const last = kit.slotList(d).at(-1);
    assert.equal(last.base, true);
    assert.equal(last.parts.length, 3);
    assert.equal(kit.slotList(d).filter((g) => g.base).length, 1);
  }
});
test("Base is what the kit says, not what is painted in skin; it is kept, and can be emptied", () => {
  const tailed = kit.newPart(doc, "Tail", { name: "Tail", material: "skin", many: false, canBeEmpty: true });
  const tail = tailed.parts.find((p) => p.name === "Tail");
  assert.equal(kit.isBase(tailed, tail), false);
  const moved = again(kit.inFolder(tailed, tail.id, true));
  assert.equal(kit.isBase(moved, moved.parts.find((p) => p.name === "Tail")), true);
  let none = doc;
  for (const p of BASE) none = kit.inFolder(none, id(p), undefined);
  assert.deepEqual(again(none).base, []);
  assert.deepEqual(again({ ...doc, base: ["gone", "face"] }).base, ["face"]);
});
test("a slot moves between folders, and is in one at a time", () => {
  const face = doc.parts.find((p) => p.name === "Face"), eyes = kit.inFolder(doc, face.id, "Eyes"), f = eyes.parts.find((p) => p.id === face.id);
  assert.deepEqual([kit.folderOf(eyes, f), kit.isBase(eyes, f)], ["Eyes", false]);
  const back = kit.inFolder(eyes, face.id, true), b = back.parts.find((p) => p.id === face.id);
  assert.deepEqual([kit.folderOf(back, b), kit.isBase(back, b), b.group], [undefined, true, undefined]);
});
test("Just this: the slot being drawn on the base, whichever it is", () => {
  assert.deepEqual(seen(at("Hair"), showing.justThis(id("Hair"))), [...BASE, "Hair"].sort());
  assert.deepEqual(seen(at("Face"), showing.justThis(id("Face"))), BASE);
});
test("Show only a slot, then again: everything is back", () => {
  const d = at("Eyelids"), on = showing.showOnly(d, showing.WHOLE_CHARACTER, d.parts.find((p) => p.name === "Eyelids"));
  assert.deepEqual(seen(d, on), [...BASE, "Eyelids"].sort());
  const off = showing.showOnly(d, on, d.parts.find((p) => p.name === "Eyelids"));
  assert.equal(seen(d, off).length, d.parts.length);
  assert.ok(showing.isWhole(off));
});
test("an eye adds to what shows alone: Eyelids, then Eyeball, without the eyelashes; and takes it away", () => {
  const d = at("Eyelids"), on = showing.justThis(id("Eyelids")), more = showing.withEyes(d, on, [id("Eyeball")]);
  assert.deepEqual(seen(d, more), [...BASE, "Eyeball", "Eyelids"].sort());
  assert.deepEqual(seen(at("Eyeball"), showing.drawingOn(doc, more, id("Eyeball"))), [...BASE, "Eyeball", "Eyelids"].sort(), "drawing on one of them keeps them");
  assert.deepEqual(seen(at("Hair"), showing.drawingOn(doc, more, id("Hair"))), [...BASE, "Hair"].sort());
  assert.deepEqual(seen(d, showing.withEyes(d, more, [id("Eyeball")])), [...BASE, "Eyelids"].sort());
});
test("Show only a folder: all of it, on the base, drawn on one of its slots", () => {
  const d = at("Hair"), to = showing.drawnIn(d, "Eyes"), there = at(to.name), on = showing.showOnly(d, showing.justThis(id("Hair")), "Eyes");
  assert.equal(kit.folderOf(d, to), "Eyes");
  assert.deepEqual(seen(there, on), [...BASE, ...d.parts.filter((p) => p.group === "Eyes").map((p) => p.name)].sort());
  assert.equal(showing.drawnIn(at("Iris"), "Eyes").name, "Iris", "the one drawn stays drawn");
});
test("the slot being drawn can't be hidden", () => {
  const d = at("Hair");
  for (const s of [showing.WHOLE_CHARACTER, showing.justThis(id("Hair"))]) assert.equal(showing.withEyes(d, s, [id("Hair")]), s);
  const hidden = showing.withEyes(d, showing.WHOLE_CHARACTER, [id("Nose")]);
  assert.ok(!seen(d, hidden).includes("Nose") && !showing.isWhole(hidden));
  assert.ok(seen(at("Nose"), hidden).includes("Nose"));
});
test("the base can be hidden and shown, alone or on the whole character", () => {
  const d = at("Hair"), alone = showing.justThis(id("Hair")), bare = showing.withBase(d, alone);
  assert.deepEqual(seen(d, bare), ["Hair"]);
  assert.deepEqual(seen(d, showing.withBase(d, bare)), [...BASE, "Hair"].sort());
  assert.deepEqual(seen(d, showing.withEyes(d, alone, [id("Ears")])), ["Body", "Face", "Hair"], "one of its slots");
  const whole = showing.withBase(d, showing.WHOLE_CHARACTER);
  assert.equal(seen(d, whole).length, d.parts.length - 3);
  assert.ok(!showing.isWhole(whole));
});
test("a hidden base stays hidden from slot to slot, but the one being drawn shows", () => {
  const d = at("Hair"), bare = showing.withBase(d, showing.justThis(id("Hair")));
  assert.deepEqual(seen(at("Nose"), showing.drawingOn(doc, bare, id("Nose"))), ["Nose"]);
  assert.deepEqual(seen(at("Iris"), showing.showOnly(d, bare, "Eyes")), d.parts.filter((p) => p.group === "Eyes").map((p) => p.name).sort());
  const face = showing.drawingOn(doc, bare, id("Face"));
  assert.deepEqual(seen(at("Face"), face), ["Face"]);
  assert.deepEqual(seen(at("Face"), showing.withBase(at("Face"), face)), BASE);
});
test("a layer's eye hides that layer, but not the one being drawn", () => {
  const d = at("Hair"), [back, front] = d.parts.find((p) => p.name === "Hair").layers, s = showing.withLayerEye(showing.withLayerEye(showing.justThis(id("Hair")), back.id), front.id);
  assert.ok(showing.unseenOf(d, s).has(back.id));
  assert.ok(!showing.unseenOf(d, s).has(front.id));
});
