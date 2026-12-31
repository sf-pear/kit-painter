import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
after(() => server.close());
const l = await server.ssrLoadModule("/src/layouts.ts");
const kit = await server.ssrLoadModule("/src/kit.ts");
const people = await server.ssrLoadModule("/src/people.ts");
const lists = await server.ssrLoadModule("/src/lists.ts");
const ids = (list) => list.map((p) => p.id);

test("a panel is on one side at a time, and keeps its fold when it moves", () => {
  const [start] = l.READY, moved = l.panelAt(start, "levels", "left", 1);
  assert.deepEqual(ids(moved.left), ["shade", "levels", "brush"]);
  assert.ok(!ids(moved.right).includes("levels"));
  assert.equal(moved.left[1].folded, true);
  assert.equal(l.isOpen(moved, "levels"), false);
  assert.equal(l.isOpen(l.withFold(moved, "levels", false), "levels"), true);
  assert.equal(l.isOpen(l.withSide(l.withFold(moved, "levels", false), "left", false), "levels"), false);
  assert.equal(l.sideOf(l.withPanel(moved, "levels", false), "levels"), undefined);
});

test("the bottom takes any panel, and one hidden comes back where it can be seen", () => {
  const [start] = l.READY, moved = l.panelAt(start, "layers", "bottom", 0);
  assert.deepEqual(ids(moved.bottom), ["layers", "people"]);
  assert.ok(!ids(moved.right).includes("layers"));
  assert.deepEqual(ids(l.panelAt(start, "people", "right", 0).right).slice(0, 2), ["people", "preview"]);
  const hidden = l.withPanel(l.withSide(start, "bottom", false), "people", false);
  assert.deepEqual(hidden.bottom, []);
  assert.equal(l.isOpen(l.withPanel(hidden, "people", true), "people"), true);
  assert.equal(l.withSize(start, "bottom", 1).size.bottom, l.LIMITS.bottom[0]);
});

test("a layout kept under a name comes back, without what the app no longer has", () => {
  const all = l.savedAs({ now: l.withSize(l.READY[1], "right", 9999), own: [] }, "Mine");
  assert.equal(all.now.size.right, l.LIMITS.right[1]);
  const back = l.readLayouts(JSON.parse(JSON.stringify({ ...all, now: { ...all.now, right: [...all.now.right, { id: "gone" }, { id: "palette" }] } })));
  assert.deepEqual(ids(back.now.right), ids(all.now.right));
  assert.equal(l.layoutNamed(back, "Mine").name, "Mine");
  assert.deepEqual(l.readLayouts("nonsense"), l.START_LAYOUTS);
});

const own = (doc, name, more = {}) => kit.newPart(doc, name, { name, palette: "", many: false, canBeEmpty: false, ...more });

test("a picture of something has it on in full, without what covers it and may be left off", () => {
  let doc = own({ ...kit.START, parts: [], stack: [], folders: [], character: { picks: {}, colours: {} } }, "Lips");
  doc = own(own(doc, "Scarf", { canBeEmpty: true }), "Beard");
  const [lips, scarf, beard] = doc.parts;
  lips.fades = true;
  const c = { ...doc.character, fades: { [lips.id]: 0 } };
  const seen = people.seenOn(doc, c, lips, lips.options[0], () => true);
  assert.equal(seen.fades[lips.id], 1);
  assert.equal(kit.wornOf(seen, scarf).length, 0);
  assert.equal(kit.wornOf(seen, beard).length, 1);
  assert.equal(kit.wornOf(people.seenOn(doc, c, lips, lips.options[0], () => false), scarf).length, 1);
  // What is behind it never comes off.
  assert.equal(kit.wornOf(people.seenOn(doc, c, beard, beard.options[0], () => true), scarf).length, 1);
  assert.equal(kit.wornOf(people.seenOn(doc, c, scarf, scarf.options[0], () => true), scarf).length, 1);
});

test("a drawing with one look keeps it as the first of its colours", () => {
  const doc = own({ ...kit.START, parts: [], stack: [], folders: [], character: { picks: {}, colours: {} } }, "Lashes"), layer = doc.parts[0].layers[0];
  assert.equal(lists.axisOf(doc, layer), undefined);
  const next = lists.withFirstColour(doc, layer, "lashes", "Lashes", "Colour 1"), its = next.parts[0].layers[0], axis = lists.axisOf(next, its);
  assert.ok(axis);
  assert.equal(lists.listFor(next, axis).colours.length, 1);
  assert.equal(lists.materialOf(next, its).id, "lashes");
  // Painted dark, it was black: that is the colour it keeps.
  const dark = lists.withFirstColour(doc, layer, "lashes", "Lashes", "Colour 1", 0.05).palettes.at(-1).colours[0].colour;
  assert.ok(parseInt(dark.slice(1, 3), 16) < 40, dark);
});
