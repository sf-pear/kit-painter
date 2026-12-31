import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, people, menus, showing, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const load = (f) => server.ssrLoadModule(`/src/${f}.ts`);
  [kit, lists, people, menus, showing] = [await load("kit"), await load("lists"), await load("people"), await load("menus"), await load("showing")];
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());
const slot = (name, d = doc) => d.parts.find((p) => p.name === name);
const at = (name) => ({ ...doc, partId: slot(name).id, layerId: slot(name).layers.at(-1).id });
const rows = (d, on, s = showing.WHOLE_CHARACTER, act = {}) => menus.menuRows(d, on, { showing: s, unseen: showing.unseenOf(d, s), kept: [true, false], undo: true, redo: false, grey: true, mirror: false, comparing: false }, act);
const names = (list) => list.filter((r) => r !== "-").map((r) => r.name);

test("each menu has its rows, in order", () => {
  const d = at("Hair");
  assert.deepEqual(names(rows(d, { kind: "slot", id: slot("Nose").id })), ["Show only", "Pin", "New option", "New option from", "Rename…", "Feature settings…", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "folder", name: "Eyes" })), ["New feature", "Rename…", "Move up", "Move down", "Ungroup"]);
  assert.deepEqual(names(rows(d, { kind: "layer", id: slot("Hair").layers[0].id })), ["Clear", "Layer settings…", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "layer", id: slot("Hair").layers[0].id, kit: true })), ["Use as mask", "Layer settings…", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "option", id: slot("Hair").options[0].id })), ["Use as guide", "Compare", "Rename…", "Duplicate", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "colour", axis: "hair", id: lists.listFor(d, "hair").colours[0].id })), ["Change…", "Duplicate", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "person", i: 0 })), ["Don't change", "New person", "Save as preset…"]);
  assert.deepEqual(names(rows(d, { kind: "canvas" })), ["Undo", "Redo", "Character", "Item", "Colour", "Grey", "Symmetry", "Face guide", "Fit", "Compare"]);
});
test("a menu leaves out what has a button on the same line", () => {
  const menusIn = [{ kind: "slot", id: slot("Nose").id }, { kind: "folder", name: "Eyes" }, { kind: "layer", id: slot("Hair").layers[0].id }];
  for (const on of menusIn) assert.ok(!names(rows(at("Hair"), on)).some((n) => ["Hide", "Show"].includes(n)), on.kind);
  assert.ok(!names(rows(at("Hair"), menusIn[1])).some((n) => ["Show only", "Pin"].includes(n)));
});
test("Pin is ticked on what is pinned; in a pinned category it can't be taken off one feature", () => {
  const pin = (d, name) => { const r = rows(d, { kind: "slot", id: slot(name).id }).find((x) => x.name === "Pin"); return [r.on, r.disabled]; };
  assert.deepEqual(pin(doc, "Nose"), [false, false]);
  assert.deepEqual(pin(kit.withKeptPart(doc, slot("Nose").id), "Nose"), [true, false]);
  assert.deepEqual(pin(doc, "Face"), [true, true]);
});
test("an option can start from any the feature has", () => {
  const hair = slot("Hair"), made = [];
  const { rows: from } = rows(at("Hair"), { kind: "slot", id: hair.id }, undefined, { newOption: (p, o) => made.push([p.id, o?.id]) }).find((r) => r.name === "New option from");
  assert.deepEqual(names(from), hair.options.map((o) => o.name));
  from[1].pick();
  assert.deepEqual(made, [[hair.id, hair.options[1].id]]);
});
test("in Kit a feature's menu leaves out what its page has", () => {
  assert.deepEqual(names(rows(at("Hair"), { kind: "slot", id: slot("Nose").id, kit: true })), ["Rename…", "Move to category", "Delete"]);
});
test("Base and its slots have the menus every folder and slot has", () => {
  assert.deepEqual(names(rows(at("Hair"), { kind: "slot", id: slot("Face").id })), ["Show only", "Pin", "New option", "New option from", "Rename…", "Feature settings…", "Delete"]);
  assert.deepEqual(names(rows(at("Hair"), { kind: "folder", name: "Base" })), names(rows(at("Hair"), { kind: "folder", name: "Eyes" })));
});
test("Move to category lists the folders, No category and New category; the one it is in is ticked", () => {
  const { rows: inside } = rows(at("Hair"), { kind: "slot", id: slot("Nose").id, kit: true }).find((r) => r.name === "Move to category");
  assert.deepEqual(names(inside), [...doc.folders.map((f) => f.name), "No category", "New category…"]);
  assert.deepEqual(names(inside.filter((r) => r.on)), ["Face"]);
});
test("what can't be done is greyed out: the last option, the last colour, an empty slot", () => {
  const off = (d, on, name) => !!rows(d, on).find((r) => r.name === name).disabled;
  assert.equal(off(doc, { kind: "slot", id: slot("Headwear").id }, "Show only"), true);
  assert.equal(off(doc, { kind: "option", id: slot("Body").options[0].id }, "Delete"), true);
  const one = lists.withColours(doc, "hair", (all) => all.slice(0, 1));
  assert.equal(off(one, { kind: "colour", axis: "hair", id: one.palettes.find((m) => m.id === "hair").colours[0].id }, "Delete"), true);
});
test("a folder is renamed, joined to another, or taken away; its slots stay", () => {
  const its = (d, f) => d.parts.filter((p) => kit.folderOf(p) === f).length, eyes = its(doc, "Eyes");
  assert.equal(its(kit.renamedFolder(doc, "Eyes", "Look"), "Look"), eyes);
  assert.equal(its(kit.renamedFolder(doc, "Eyes", "Face"), "Face"), eyes + its(doc, "Face"));
  assert.equal(its(kit.renamedFolder(doc, "Eyes", "Base"), "Base"), 3 + eyes);
  const flat = kit.ungrouped(doc, "Eyes");
  assert.deepEqual([its(flat, "Eyes"), its(flat, undefined), flat.parts.length], [0, eyes, doc.parts.length]);
});
test("deleting a slot takes it out of the stack, and draws on another", () => {
  const face = slot("Face"), next = kit.withoutPart(at("Face"), face.id);
  assert.ok(!next.parts.includes(face) && !next.stack.includes("face-skin"));
  assert.ok(next.parts.some((p) => p.id === next.partId && p.layers.some((l) => l.id === next.layerId)));
  const other = kit.withoutPart(at("Hair"), face.id);
  assert.equal(other.partId, slot("Hair").id);
});
test("a colour's copy is right after it; a new person takes one place only", () => {
  const all = lists.listFor(doc, "hair").colours, next = lists.withCopy(doc, "hair", all[1].id, { id: "x", name: "Black 2" });
  assert.deepEqual(lists.listFor(next, "hair").colours.map((c) => c.id), [all[0].id, all[1].id, "x", all[2].id, all[3].id]);
  assert.equal(lists.listFor(next, "hair").colours[2].colour, all[1].colour);
  const d = { ...doc, cast: people.rolled(doc) }, was = people.castOf(d).people, now = people.castOf(people.withNewPerson(d, 2, slot("Hair"))).people;
  assert.deepEqual([now[0], now[1], now[3]], [was[0], was[1], was[3]]);
  assert.notDeepEqual(now[2], was[2]);
  const drawn = people.withNewPerson(d, 0, slot("Hair"));
  assert.equal(kit.pickOf(drawn.character, slot("Hair")).id, kit.pickOf(d.character, slot("Hair")).id);
});
