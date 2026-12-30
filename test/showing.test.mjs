import { usualKit } from "./usual-kit.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, showing, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  showing = await server.ssrLoadModule("/src/showing.ts");
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());
const id = (name) => doc.parts.find((p) => p.name === name).id;
const at = (name) => { const p = doc.parts.find((x) => x.name === name); return { ...doc, partId: p.id, layerId: p.layers.at(-1).id }; };
/** The slots that show, by name. */
const seen = (d, s) => { const off = showing.unseenOf(d, s); return d.parts.filter((p) => !off.has(p.id)).map((p) => p.name).sort(); };
const BASE = ["Body", "Ears", "Face"];
const again = (d) => kit.readDoc(JSON.parse(JSON.stringify(d)));

const part = (d, name) => d.parts.find((p) => p.name === name);
const listed = (d) => kit.slotList(d).map((g) => [g.name, g.parts.map((p) => p.name)]);

test("the sample and a new kit come with Face, Body and Ears in Base, listed last and kept showing", () => {
  for (const d of [doc, usualKit(kit, 768, 768, kit.USUAL_PARTS.map((u) => u.name))]) {
    const last = kit.slotList(d).at(-1);
    assert.deepEqual([last.name, last.keep, last.parts.map((p) => p.name).sort()], ["Base", true, BASE]);
    assert.deepEqual(d.folders.filter((f) => f.keep).map((f) => f.name), ["Base"]);
  }
});
test("Base is a folder like any other: renamed, no longer kept showing, or taken away", () => {
  const named = again(kit.renamedFolder(doc, "Base", "Body parts"));
  assert.deepEqual(named.folders.at(-1), { name: "Body parts", keep: true });
  assert.deepEqual(seen({ ...named, partId: id("Hair") }, showing.justThis(id("Hair"))), [...BASE, "Hair"].sort());
  const off = again(kit.withKeptFolder(doc, "Base"));
  assert.deepEqual(seen({ ...off, partId: id("Hair") }, showing.justThis(id("Hair"))), ["Hair"]);
  const none = again(kit.ungrouped(doc, "Base"));
  assert.ok(!none.folders.some((f) => f.name === "Base"));
  assert.deepEqual([listed(none)[0][0], [...listed(none)[0][1]].sort()], [undefined, BASE], "slots in no folder are listed outside the folders");
});
test("any folder can be kept showing", () => {
  const d = { ...kit.withKeptFolder(doc, "Eyes"), partId: id("Hair") }, eyes = d.parts.filter((p) => p.group === "Eyes").map((p) => p.name);
  assert.deepEqual(seen(d, showing.justThis(id("Hair"))), [...BASE, ...eyes, "Hair"].sort());
  const worn = d.parts.filter((p) => kit.wornOf(d.character, p).length).map((p) => p.name);
  assert.deepEqual(seen(d, showing.withKeptEyes(d, showing.justThis(id("Hair")))).filter((n) => worn.includes(n)), ["Hair"], "all of them hidden at once");
});
test("folders keep their order, can be empty, and move up and down", () => {
  const d = again(kit.withNewFolder(doc, " Props ")), names = (x) => x.folders.map((f) => f.name);
  assert.deepEqual(names(d), ["Props", ...names(doc)]);
  assert.deepEqual(listed(d)[0], ["Props", []]);
  assert.equal(kit.withNewFolder(d, "Eyes").folders.length, d.folders.length, "one there already isn't made again");
  const down = kit.movedFolder(d, "Props", 1);
  assert.deepEqual(names(down).slice(0, 2), [names(doc)[0], "Props"]);
  assert.equal(kit.movedFolder(d, "Props", -1), d);
});
test("a slot moves between folders, is in one at a time, and the folder it left stays", () => {
  const eyes = kit.inFolder(doc, id("Blush"), "Eyes");
  assert.equal(part(eyes, "Blush").group, "Eyes");
  assert.deepEqual(listed(eyes).find(([n]) => n === "Makeup"), ["Makeup", []]);
  assert.equal(kit.inFolder(eyes, id("Blush"), undefined).parts.find((p) => p.name === "Blush").group, undefined);
  assert.equal(kit.inFolder(doc, id("Blush"), "New one").folders[0].name, "New one");
});
test("Just this: the slot being drawn with what is kept showing, whichever it is", () => {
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
  assert.equal(kit.folderOf(to), "Eyes");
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
test("what is kept showing can be hidden and shown, alone or on the whole character", () => {
  const d = at("Hair"), alone = showing.justThis(id("Hair")), bare = showing.withKeptEyes(d, alone);
  assert.deepEqual(seen(d, bare), ["Hair"]);
  assert.deepEqual(seen(d, showing.withKeptEyes(d, bare)), [...BASE, "Hair"].sort());
  assert.deepEqual(seen(d, showing.withEyes(d, alone, [id("Ears")])), ["Body", "Face", "Hair"], "one of its slots");
  const whole = showing.withKeptEyes(d, showing.WHOLE_CHARACTER);
  assert.equal(seen(d, whole).length, d.parts.length - 3);
  assert.ok(!showing.isWhole(whole));
});
test("kept showing but hidden, it stays hidden from slot to slot, but the one being drawn shows", () => {
  const d = at("Hair"), bare = showing.withKeptEyes(d, showing.justThis(id("Hair")));
  assert.deepEqual(seen(at("Nose"), showing.drawingOn(doc, bare, id("Nose"))), ["Nose"]);
  assert.deepEqual(seen(at("Iris"), showing.showOnly(d, bare, "Eyes")), d.parts.filter((p) => p.group === "Eyes").map((p) => p.name).sort());
  const face = showing.drawingOn(doc, bare, id("Face"));
  assert.deepEqual(seen(at("Face"), face), ["Face"]);
  assert.deepEqual(seen(at("Face"), showing.withKeptEyes(at("Face"), face)), BASE);
});
test("a layer's eye hides that layer, but not the one being drawn", () => {
  const d = at("Hair"), [back, front] = d.parts.find((p) => p.name === "Hair").layers, s = showing.withLayerEye(showing.withLayerEye(showing.justThis(id("Hair")), back.id), front.id);
  assert.ok(showing.unseenOf(d, s).has(back.id));
  assert.ok(!showing.unseenOf(d, s).has(front.id));
});
test("a slot kept showing by itself, and one shown with another", () => {
  const kept = { ...kit.withKeptPart(doc, id("Nose")), partId: id("Hair") };
  assert.deepEqual(seen(kept, showing.justThis(id("Hair"), kept)), [...BASE, "Hair", "Nose"].sort());
  const d = { ...kit.withShownWith(doc, id("Hair"), id("Eyebrows")), partId: id("Hair") }, on = showing.justThis(id("Hair"), d);
  assert.deepEqual(seen(d, on), [...BASE, "Eyebrows", "Hair"].sort());
  assert.ok(showing.isJustThis(on, id("Hair"), d));
  // Going to draw on what only came along shows that one by itself.
  assert.deepEqual(seen({ ...d, partId: id("Eyebrows") }, showing.drawingOn(d, on, id("Eyebrows"))), [...BASE, "Eyebrows"].sort());
  assert.equal(kit.withShownWith(d, id("Hair"), id("Eyebrows")).parts.find((p) => p.name === "Hair").with, undefined);
});
