import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";
import { usualKit } from "./usual-kit.mjs";

let server, kit, steps, stepping, painting, keys;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  [kit, steps, stepping, painting, keys] = await Promise.all(["kit", "paint/steps", "stepping", "paint/painting", "keys"].map((x) => server.ssrLoadModule(`/src/${x}.ts`)));
});
after(() => server.close());

/** A kit with a feature in a category, one with two layers, and one that fades. */
const made = () => usualKit(kit, 64, 64, ["Face", "Mouth", "Hair"]);
/** A kit as the app has it: `change` is one step, `look` is none. */
const open = (doc) => {
  const past = new steps.Steps(), app = { doc, past };
  app.change = (edit, label, key) => {
    const was = app.doc;
    app.doc = edit(was);
    past.note({ key, label, before: was, after: app.doc, apply: (from, to) => { app.doc = stepping.stepTo(app.doc, from, to); app.ends = [from, to]; } });
  };
  app.look = (to) => { app.doc = { ...app.doc, ...to }; };
  return app;
};
const part = (doc, name) => doc.parts.find((p) => p.name === name);
const renamed = (id, name) => (d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? { ...p, name } : p)) });
/** All of the kit but what is picked in it. */
const data = ({ partId, optionId, layerId, ...rest }) => JSON.parse(JSON.stringify(rest));

test("every kind of change to the kit goes back and on again, one at a time", () => {
  const start = made(), hair = part(start, "Hair"), mouth = part(start, "Mouth"), app = open(start), seen = [data(start)];
  const does = [
    renamed(hair.id, "Mane"),
    (d) => kit.inFolder(d, hair.id, "Face"),
    (d) => kit.withNewCategory(d, "Extras"),
    (d) => kit.renamedFolder(d, "Extras", "More"),
    (d) => ({ ...d, parts: d.parts.map((p) => (p.id === hair.id ? { ...p, canBeEmpty: undefined, options: p.options.map((o) => ({ ...o, about: "Long" })) } : p)) }),
    (d) => kit.withFading(d, mouth.id, true),
    (d) => kit.withNewMask(d, hair.id, "mask"),
    (d) => kit.withPlanned(d, hair.id, { id: "second", name: "Hair 2" }),
    (d) => kit.withLevels(d, `second:${hair.layers[0].id}`, { black: 10, white: 240, gamma: 1 }),
    (d) => kit.withoutStrayLevels(kit.withoutOption(d, hair.id, "second")),
    (d) => ({ ...d, palettes: d.palettes.map((m) => (m.id === hair.layers[0].palette ? { ...m, blend: "overlay" } : m)) }),
    (d) => ({ ...d, palettes: d.palettes.map((m) => (m.id === hair.layers[0].palette ? { ...m, opacity: 0.4 } : m)) }),
    (d) => ({ ...d, saved: [{ ...d.character, id: "one", name: "Someone" }] }),
    (d) => ({ ...d, saved: [] }),
    (d) => ({ ...d, guide: { on: true, style: "anime" } }),
    (d) => kit.withoutPart(d, mouth.id),
  ];
  does.forEach((edit, i) => { app.change(edit, `${i}`); seen.push(data(app.doc)); });
  seen.slice(1).forEach((x, i) => assert.notDeepEqual(x, seen[i], `${i} changes something`));
  for (let i = does.length - 1; i >= 0; i--) { app.past.undo(); assert.deepEqual(data(app.doc), seen[i], `undo ${i}`); }
  assert.ok(!app.past.canUndo);
  for (let i = 1; i <= does.length; i++) { app.past.redo(); assert.deepEqual(data(app.doc), seen[i], `redo ${i}`); }
  app.past.jumpTo(3);
  assert.deepEqual(data(app.doc), seen[3]);
  app.past.jumpTo(9);
  assert.deepEqual(data(app.doc), seen[9]);
});

test("what is picked, and whether the guide shows, is no step and stays", () => {
  const app = open({ ...made(), guide: { on: false, style: "anime" } }), hair = part(app.doc, "Hair"), face = part(app.doc, "Face");
  app.change(renamed(hair.id, "Mane"), "a");
  app.look({ partId: face.id, optionId: face.options[0].id, layerId: face.layers[0].id, guide: { ...app.doc.guide, on: true } });
  app.past.undo();
  assert.deepEqual([part(app.doc, "Hair")?.id, app.doc.partId, app.doc.guide.on], [hair.id, face.id, true]);
  app.change((d) => ({ ...d, guide: { ...d.guide, style: "chibi" } }), "b");
  app.look({ guide: { ...app.doc.guide, on: false } });
  app.past.undo();
  assert.deepEqual(app.doc.guide, { on: false, style: "anime" });
});

test("something picked that undo takes away is no longer picked", () => {
  const app = open(made()), was = app.doc.partId;
  app.change((d) => kit.newFeature(d, "Wings", undefined), "a");
  const wings = part(app.doc, "Wings");
  app.look({ partId: wings.id, optionId: wings.options[0].id, layerId: wings.layers[0].id });
  app.past.undo();
  assert.equal(app.doc.partId, was);
  assert.ok(app.doc.parts.some((p) => p.id === app.doc.partId && p.layers.some((l) => l.id === app.doc.layerId)));
});

test("undo says where to look", () => {
  const app = open(made()), hair = part(app.doc, "Hair"), face = part(app.doc, "Face"), at = () => stepping.changedAt(app.doc, ...app.ends);
  const on = (p) => app.look({ partId: p.id, optionId: p.options[0].id, layerId: p.layers[0].id });
  app.change(renamed(hair.id, "Mane"), "name"); on(face); app.past.undo();
  assert.equal(at().part, hair.id);
  app.change((d) => kit.withoutOption(kit.withPlanned(d, hair.id, { id: "two", name: "2" }), hair.id, hair.options[0].id), "options"); on(face); app.past.undo();
  assert.deepEqual([at().part, at().option], [hair.id, hair.options[0].id], "the option that is back");
  const key = `${hair.options[0].id}:${hair.layers[1].id}`;
  app.change((d) => kit.withLevels(d, key, { black: 9, white: 255, gamma: 1 }), "levels"); app.past.undo();
  assert.deepEqual(at(), { part: hair.id, option: hair.options[0].id, layer: hair.layers[1].id });
  app.change((d) => kit.withPlanned(d, hair.id, { id: "bob", name: "Bob" }), "planned");
  const wear = (id) => (d) => ({ ...d, character: kit.withPick(d.character, hair.id, id) });
  app.change(wear("bob"), "worn"); app.look({ partId: hair.id, optionId: "bob" }); app.past.undo();
  assert.equal(at()?.option, hair.options[0].id, "what was worn is drawn again");
  app.past.redo(); app.look({ optionId: hair.options[0].id }); app.past.undo();
  assert.equal(at(), undefined, "what was drawn but not worn stays");
  app.change((d) => ({ ...d, name: "Other" }), "kit"); app.past.undo();
  assert.equal(at(), undefined);
  app.change((d) => ({ ...d, saved: [{ ...d.character, id: "one", name: "One" }] }), "saved");
  app.past.undo(); assert.equal(stepping.savedAt(...app.ends), undefined);
  app.past.redo(); assert.equal(stepping.savedAt(...app.ends), "one");
  app.change((d) => ({ ...renamed(hair.id, "Mane")(d), saved: d.saved.map((x) => ({ ...x, links: [["a", "b"]] })) }), "palette");
  app.past.undo(); assert.equal(stepping.savedAt(...app.ends), undefined, "a character that only went along is not where to look");
});

test("a drag or a visit to a text box is one step, the next one is another", () => {
  const app = open(made()), was = app.doc.name;
  for (const name of ["M", "Mi", "Mia"]) app.change((d) => ({ ...d, name }), name, "name:1");
  app.change((d) => ({ ...d, name: "Mia!" }), "Mia!", "name:2");
  assert.equal(app.past.entries().length, 2);
  app.past.undo(); assert.equal(app.doc.name, "Mia");
  app.past.undo(); assert.equal(app.doc.name, was);
  app.past.redo(); app.change((d) => ({ ...d, name: "Mo" }), "Mo", "name:1");
  assert.deepEqual([app.past.entries().length, app.past.canRedo], [2, false], "after a redo it is a new step");
});

test("a deleted drawing is kept for as long as undo can bring it back", () => {
  const app = open(made()), hair = part(app.doc, "Hair"), keys = kit.pictureKeys(app.doc), its = keys.filter((k) => k.startsWith(hair.options[0].id));
  app.change((d) => kit.withoutPart(d, hair.id), "delete");
  assert.deepEqual(stepping.drawingsMoved(...[app.past.held()[0], app.doc]).gone.sort(), its.sort());
  assert.deepEqual(stepping.strays(keys, app.doc, () => app.past.held()), []);
  app.past.undo();
  assert.deepEqual(stepping.drawingsMoved(...app.ends).back.sort(), its.sort());
  app.past.redo();
  for (let i = 0; i <= steps.MAX_CHANGES; i++) app.change((d) => ({ ...d, name: `${i}` }), "name");
  assert.equal(app.past.entries().length, steps.MAX_CHANGES);
  assert.deepEqual(stepping.strays(keys, app.doc, () => app.past.held()).sort(), its.sort());
});

test("a stroke that was never meant leaves redo as it was", () => {
  const app = open(made()), was = app.doc.name;
  app.change((d) => ({ ...d, name: "Mia" }), "name");
  app.past.undo();
  app.change((d) => ({ ...d, name: "slip" }), "slip");
  app.past.takeBack();
  assert.equal(app.doc.name, was);
  app.past.redo();
  assert.equal(app.doc.name, "Mia");
});

test("pictures and the kit share one undo, in order, and what is tied goes together", () => {
  const p = new painting.Painting(1, 1), looks = {};
  p.layer = (id) => ({ snapshot: () => looks[id] ?? "", restore: (to) => { looks[id] = to; }, settle: () => {} });
  let name = "";
  const say = (to, tied) => { const was = name; name = to; p.note({ label: to, tied, before: { was }, after: { was: to }, apply: (_, x) => { name = x.was; } }); };
  p.where = "draw"; p.remember("a", false, "Ink"); looks.a = "line";
  p.where = "kit"; say("Mane");
  say("Import"); p.remember("a", true, "Import"); looks.a = "new"; p.remember("b", true, "Import"); looks.b = "new";
  assert.deepEqual(p.entries().map((e) => e.label), ["Ink", "Mane", "Import"]);
  assert.deepEqual(p.undo().sort(), ["a", "b"]);
  assert.deepEqual([looks.a, looks.b, name, p.went], ["line", "", "Mane", "kit"]);
  p.undo(); p.undo();
  assert.deepEqual([looks.a, name, p.went, p.canUndo], ["", "", "draw", false]);
  assert.deepEqual(p.entries().map((e) => [e.label, e.undone]), [["Ink", true], ["Mane", true], ["Import", true]]);
  p.jumpTo(3);
  assert.deepEqual([looks.a, looks.b, name], ["new", "new", "Import"]);
  // The pictures have a lower limit; a step goes with all that is tied to it.
  for (let i = 0; i < painting.MAX_STEPS; i++) p.remember("c", false, "Ink");
  assert.deepEqual([p.entries().length, p.entries()[0].label], [painting.MAX_STEPS, "Ink"]);
});

test("the keys for undo and redo", () => {
  const key = (k, more) => keys.undoKey({ key: k, ctrlKey: true, metaKey: false, shiftKey: false, ...more });
  assert.deepEqual([key("z"), key("Z", { shiftKey: true }), key("y"), key("z", { ctrlKey: false, metaKey: true }), key("z", { ctrlKey: false }), key("b")], ["undo", "redo", "redo", "undo", undefined, undefined]);
});

test("one press is one hold, though it gives focus as well", () => {
  const was = globalThis.window, on = new EventTarget();
  globalThis.window = on;
  let holds = 0;
  const stop = keys.watchHolds(() => { holds++; });
  const send = (type, more) => { on.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, pointerType: "mouse", ...more })); return holds; };
  assert.deepEqual([send("pointerdown"), send("focusin"), send("pointerup")], [1, 1, 1]);
  // Gone into with the keyboard.
  assert.equal(send("focusin"), 2);
  // A hand put down while the pen draws, and taken away before it.
  const pen = { pointerId: 2, pointerType: "pen" }, hand = { pointerId: 3, pointerType: "touch" };
  assert.deepEqual([send("pointerdown", pen), send("pointerdown", hand), send("pointerup", hand), send("focusin"), send("pointerup", pen), send("focusin")], [3, 3, 3, 3, 3, 4]);
  stop();
  assert.equal(send("pointerdown"), 4);
  globalThis.window = was;
});
