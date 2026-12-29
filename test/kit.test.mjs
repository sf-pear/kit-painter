import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, names, lists;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
  names = await server.ssrLoadModule("/src/import-names.ts");
});
after(() => server.close());
const layerOf = (doc, part, name) => doc.parts.find((p) => p.name === part).layers.find((l) => l.name === name);
const again = (doc) => kit.readDoc(JSON.parse(JSON.stringify(doc)));

test("a new kit's eyes are cut by the eyelids, in whatever order the parts were added", () => {
  const made = kit.newKit(768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  let late = kit.newKit(768, 768, ["Face"]);
  for (const n of ["Eyelids", "Iris", "Pupil", "Eyeball"]) late = kit.newPart(late, n);
  for (const doc of [made, late]) {
    const opening = layerOf(doc, "Eyelids", "Opening");
    for (const [p, l] of [["Iris", "Iris"], ["Pupil", "Pupil"], ["Eyeball", "White"]]) assert.equal(layerOf(doc, p, l).clip, opening.id);
    const shown = kit.stackOf(doc, doc.character, "#c89068");
    assert.ok(!shown.some((x) => x.id.endsWith(opening.id)), "the opening itself is never shown");
    assert.equal(shown.filter((x) => x.clip).length, 3);
    assert.equal(kit.groupsOf(doc.parts).filter((g) => g.name === "Eyes").length, 1);
  }
});
test("a layer whose opening is gone, or no opening any more, is whole", () => {
  const doc = kit.newKit(768, 768, ["Iris", "Eyelids"]);
  const gone = again({ ...doc, parts: doc.parts.filter((p) => p.name !== "Eyelids") });
  assert.equal(layerOf(gone, "Iris", "Iris").clip, undefined);
  const lids = doc.parts.find((p) => p.name === "Eyelids");
  const painted = again({ ...doc, parts: doc.parts.map((p) => (p === lids ? { ...p, layers: p.layers.map((l) => ({ ...l, mask: undefined })) } : p)) });
  assert.equal(layerOf(painted, "Iris", "Iris").clip, undefined);
});
test("a beard follows the hair until it has its own colour", () => {
  const doc = kit.newKit(768, 768, ["Facial hair", "Hair"]);
  const ramp = (c) => kit.stackOf(doc, { ...doc.character, ...c }, "#c89068").find((x) => x.id.endsWith(layerOf(doc, "Facial hair", "Hair").id)).ramp;
  const [one, two] = lists.listFor(doc, "hair").colours.map((c) => c.id);
  assert.deepEqual(ramp({ hair: one }), ramp({ hair: two, beard: one }));
  assert.notDeepEqual(ramp({ hair: two }), ramp({ hair: two, beard: one }));
});
test("random characters have matching hair, eyebrows and beard", () => {
  const doc = kit.newKit(768, 768, ["Facial hair", "Eyebrows", "Hair", "Freckles and marks"]);
  for (let i = 0; i < 40; i++) { const c = kit.randomCharacter(doc); assert.equal(c.brows, undefined); assert.equal(c.beard, undefined); }
});
test("a part that fades shows as strongly as the character says, and that is kept", () => {
  const doc = kit.newKit(768, 768, ["Freckles and marks"]), part = doc.parts[0];
  const c = kit.wearingOnly({ ...doc.character, fades: { [part.id]: 0.5 } }, part, part.options[0].id);
  const full = kit.stackOf(doc, { ...c, fades: undefined }, "#c89068")[0].opacity;
  assert.equal(kit.stackOf(doc, c, "#c89068")[0].opacity, full * 0.5);
  assert.deepEqual(again({ ...doc, character: c }).character.fades, { [part.id]: 0.5 });
});
test("the starter kit is whole: every option has its drawings, every cut its opening", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/starter.kit.json", import.meta.url), "utf8"));
  assert.deepEqual(kit.pictureKeys(file.doc).filter((k) => !file.pictures[k]), []);
  assert.deepEqual(Object.keys(file.pictures).filter((k) => !kit.pictureKeys(file.doc).includes(k)), []);
  for (const p of file.doc.parts) for (const l of p.layers) if (["Eyeball", "Iris", "Pupil", "Eye shine"].includes(p.name)) assert.ok(kit.openingOf(file.doc, l));
});
test("file names find the eye's parts, in new kits and in ones from before", () => {
  const now = kit.newKit(768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  const files = ["iris_blue.png", "pupil_slit.png", "sclera_red.png", "lid_hooded_mask.png", "lid_hooded_lids.png"];
  assert.deepEqual(names.guessAll(now, files).map((g) => g.part), ["Iris", "Pupil", "Eyeball", "Eyelids", "Eyelids"]);
  assert.equal(names.guessAll(now, files)[3].layer, "Opening");
  const before = again({ ...now, parts: [{ id: "a", name: "Eyeball", layers: [{ id: "w", name: "Whites", material: "plain" }, { id: "i", name: "Iris", material: "eyes" }], options: [{ id: "o", name: "Eyeball 1" }] }] });
  assert.deepEqual(names.guessAll(before, files.slice(0, 2)).map((g) => [g.part, g.layer]), [["Eyeball", "Iris"], ["Eyeball", "Iris"]]);
});

test("image names find the eyes of new and older kits", () => {
  const files = ["iris.png", "pupil.png", "sclera.png"];
  const guess = (doc) => names.guessAll(doc, files).map((g) => g.part + (g.layer ? "/" + g.layer : ""));
  const now = kit.newKit(768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  const eyeball = now.parts.find((p) => p.name === "Eyeball");
  assert.ok(guess(now)[0].startsWith("Iris") && guess(now)[1].startsWith("Pupil") && guess(now)[2].startsWith("Eyeball"));
  const whites = { ...now, parts: now.parts.map((p) => (p === eyeball ? { ...p, name: "Eye whites" } : p)) };
  assert.ok(guess(whites)[2].startsWith("Eye whites"));
  const one = { ...now, parts: [{ ...eyeball, layers: [{ ...eyeball.layers[0], name: "Whites" }, { ...eyeball.layers[0], id: "i", name: "Iris" }] }] };
  assert.deepEqual(guess(one), ["Eyeball/Iris", "Eyeball/Iris", "Eyeball/Whites"]);
});
test("a kit from a newer app is refused, and what this one doesn't know is kept", () => {
  const doc = kit.newKit(768, 768, ["Face"]), file = (more) => JSON.stringify({ kit: kit.FORMAT, size: 768, doc, pictures: {}, ...more });
  assert.equal(kit.readKitFile(file({ kit: kit.FORMAT + 1 })), "newer");
  assert.equal(kit.readKitFile(file({ doc: { ...doc, format: kit.FORMAT + 1 } })), "newer");
  assert.equal(kit.readKitFile("{}"), undefined);
  assert.equal(kit.readDoc({ ...doc, format: kit.FORMAT + 1 }), undefined);
  const more = again({ ...doc, rules: [1], character: { ...doc.character, sliders: { a: 2 } }, materials: doc.materials.map((m) => ({ ...m, glow: 1 })), parts: doc.parts.map((p) => ({ ...p, odds: "rare" })) });
  assert.deepEqual([more.rules, more.character.sliders, more.materials[0].glow, more.parts[0].odds], [[1], { a: 2 }, 1, "rare"]);
});

test("a layer that keeps its colours has no colour choice or material, and goes back as it was", () => {
  const doc = kit.newKit(64, 64, ["Face", "Tops"]), top = doc.parts[1].layers[0];
  const kept = kit.withKeep(doc, { [top.id]: true }), l = kept.parts[1].layers[0];
  assert.equal(lists.axisOf(kept, l), undefined);
  assert.ok(!lists.axesOf(kept).includes(top.id));
  const shown = kit.stackOf(kept, kept.character, "#c89068").find((x) => x.id.endsWith(top.id));
  assert.deepEqual([shown.keep, shown.opacity, shown.blend], [true, 1, "normal"]);
  assert.ok(kit.stackOf(doc, doc.character, "#c89068").every((x) => !("keep" in x)));
  const read = kit.readDoc(JSON.parse(JSON.stringify(kept)));
  assert.equal(read.parts[1].layers[0].keep, true);
  assert.deepEqual(kit.withKeep(kept, { [top.id]: false }).parts[1].layers[0], { ...top, keep: undefined });
});

test("a kept layer's blend and opacity are shown and stored, and the old tick box is Multiply", () => {
  const doc = kit.withKeep(kit.newKit(64, 64, ["Tops"]), {}), top = doc.parts[0].layers[0];
  const with_ = (more) => kit.readDoc(JSON.parse(JSON.stringify({ ...doc, format: 4, parts: [{ ...doc.parts[0], layers: [{ ...top, keep: true, ...more }] }] })));
  const shown = (d) => { const x = kit.stackOf(d, d.character, "#c89068")[0]; return [x.blend, x.opacity]; };
  assert.deepEqual(shown(with_({ darkens: true })), ["multiply", 1]);
  assert.ok(!("darkens" in with_({ darkens: true }).parts[0].layers[0]));
  assert.deepEqual(shown(with_({ blend: "overlay", opacity: 0.4 })), ["overlay", 0.4]);
  assert.deepEqual(shown(with_({ blend: "nonsense", opacity: 7 })), ["normal", 1]);
});

test("Show only this: a tattoo keeps the bare face and body under it, a hairstyle shows alone", () => {
  const doc = kit.newKit(768, 768, kit.USUAL_PARTS.map((u) => u.name));
  const shown = (name) => doc.parts.filter((p) => kit.shownAlone(doc, doc.parts.find((x) => x.name === name).id).has(p.id)).map((p) => p.name).sort();
  assert.deepEqual(shown("Tattoos"), ["Body", "Ears", "Face", "Tattoos"]);
  assert.deepEqual(shown("Hair"), ["Hair"]);
});
