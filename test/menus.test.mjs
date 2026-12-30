import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, people, menus, showing, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const load = (f) => server.ssrLoadModule(`/src/${f}.ts`);
  [kit, lists, people, menus, showing] = [await load("kit"), await load("lists"), await load("people"), await load("menus"), await load("showing")];
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());
const slot = (name, d = doc) => d.parts.find((p) => p.name === name);
const at = (name) => ({ ...doc, partId: slot(name).id, layerId: slot(name).layers.at(-1).id });
const rows = (d, on, s = showing.WHOLE_CHARACTER, act = {}) => menus.menuRows(d, on, { showing: s, unseen: showing.unseenOf(d, s), kept: [true, false], undo: true, redo: false, grey: true, mirror: false, comparing: false }, act);
const names = (list) => list.filter((r) => r !== "-").map((r) => r.name);

test("each menu has its rows, in order", () => {
  const d = at("Hair");
  assert.deepEqual(names(rows(d, { kind: "slot", id: slot("Nose").id })), ["Show only", "Hide", "New nose", "Rename…", "Move to folder", "Slot settings…", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "folder", name: "Eyes" })), ["Show only", "Hide", "Rename…", "New slot", "Ungroup"]);
  assert.deepEqual(names(rows(d, { kind: "layer", id: slot("Hair").layers[0].id })), ["Hide", "Import image…", "Export", "Levels", "Clear", "Layer settings…"]);
  assert.deepEqual(names(rows(d, { kind: "option", id: slot("Hair").options[0].id })), ["Use as guide", "Compare", "Rename…", "Duplicate", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "colour", axis: "hair", id: lists.listFor(d, "hair").colours[0].id })), ["Change…", "Duplicate", "Delete"]);
  assert.deepEqual(names(rows(d, { kind: "person", i: 0 })), ["Keep", "New person", "Save as preset…"]);
  assert.deepEqual(names(rows(d, { kind: "canvas" })), ["Undo", "Redo", "Whole character", "Just this", "Colour", "Grey", "Mirror", "Face guide", "Fit to screen", "Compare"]);
});
test("the base can be hidden, but has no Show only", () => {
  assert.deepEqual(names(rows(at("Hair"), { kind: "slot", id: slot("Face").id })), ["Hide", "New face shape", "Rename…", "Move to folder", "Slot settings…", "Delete"]);
  assert.deepEqual(names(rows(at("Hair"), { kind: "base" })), ["Hide", "New slot"]);
});
test("Move to folder lists the folders, Base, No folder and New folder; the one it is in is ticked", () => {
  const { rows: inside } = rows(at("Hair"), { kind: "slot", id: slot("Nose").id }).find((r) => r.rows);
  assert.deepEqual(names(inside), ["Base", ...kit.foldersOf(doc), "No folder", "New folder…"]);
  assert.deepEqual(names(inside.filter((r) => r.on)), ["Face"]);
});
test("what can't be done is greyed out: hiding what is drawn, the last option, the last colour, an empty slot", () => {
  const off = (d, on, name) => !!rows(d, on).find((r) => r.name === name).disabled;
  const hair = slot("Hair");
  assert.equal(off(at("Hair"), { kind: "slot", id: hair.id }, "Hide"), true);
  assert.equal(off(at("Nose"), { kind: "slot", id: hair.id }, "Hide"), false);
  assert.equal(off(at("Hair"), { kind: "layer", id: hair.layers.at(-1).id }, "Hide"), true);
  assert.equal(off(at("Hair"), { kind: "layer", id: hair.layers[0].id }, "Hide"), false);
  assert.equal(off(doc, { kind: "slot", id: slot("Headwear").id }, "Show only"), true);
  assert.equal(off(doc, { kind: "option", id: slot("Body").options[0].id }, "Delete"), true);
  const one = lists.withColours(doc, "hair", (all) => all.slice(0, 1));
  assert.equal(off(one, { kind: "colour", axis: "hair", id: one.lists.find((l) => l.id === "hair").colours[0].id }, "Delete"), true);
});
test("a folder is renamed, joined to another, sent to the base, or taken away; its slots stay", () => {
  const its = (d, f) => d.parts.filter((p) => kit.folderOf(d, p) === f).length, eyes = its(doc, "Eyes");
  assert.equal(its(kit.renamedFolder(doc, "Eyes", "Look"), "Look"), eyes);
  assert.equal(its(kit.renamedFolder(doc, "Eyes", "Face"), "Face"), eyes + its(doc, "Face"));
  assert.equal(kit.renamedFolder(doc, "Eyes", true).base.length, 3 + eyes);
  const flat = kit.ungrouped(doc, "Eyes");
  assert.deepEqual([its(flat, "Eyes"), its(flat, undefined), flat.parts.length], [0, eyes + 3, doc.parts.length], "the base's three are in no named folder either");
});
test("deleting a slot takes it out of the stack and the base, and draws on another", () => {
  const face = slot("Face"), next = kit.withoutPart(at("Face"), face.id);
  assert.ok(!next.parts.includes(face) && !next.base.includes(face.id) && !next.stack.includes("face-skin"));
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
