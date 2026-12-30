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
    const opening = layerOf(doc, "Eyelids", "Cutout");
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
test("file names find the eye's parts, whatever they are called", () => {
  const now = kit.newKit(768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  const files = ["iris_blue.png", "pupil_slit.png", "sclera_red.png", "lid_hooded_mask.png", "lid_hooded_lids.png"];
  assert.deepEqual(names.guessAll(now, files).map((g) => g.part), ["Iris", "Pupil", "Eyeball", "Eyelids", "Eyelids"]);
  assert.equal(names.guessAll(now, files)[3].layer, "Cutout");
});

test("a kit of another format is refused, and what this one doesn't know is kept", () => {
  const doc = kit.newKit(768, 768, ["Face"]), file = (more) => JSON.stringify({ kit: kit.FORMAT, doc, pictures: {}, ...more });
  for (const format of [kit.FORMAT + 1, kit.FORMAT - 1, undefined]) assert.equal(kit.readKitFile(file({ doc: { ...doc, format } })), "other");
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

test("a kept layer's blend and opacity are shown and stored", () => {
  const doc = kit.withKeep(kit.newKit(64, 64, ["Tops"]), {}), top = doc.parts[0].layers[0];
  const with_ = (more) => kit.readDoc(JSON.parse(JSON.stringify({ ...doc, parts: [{ ...doc.parts[0], layers: [{ ...top, keep: true, ...more }] }] })));
  const shown = (d) => { const x = kit.stackOf(d, d.character, "#c89068")[0]; return [x.blend, x.opacity]; };
  assert.deepEqual(shown(with_({ blend: "overlay", opacity: 0.4 })), ["overlay", 0.4]);
  assert.deepEqual(shown(with_({ blend: "nonsense", opacity: 7 })), ["normal", 1]);
});

test("Show only this: the bare face, body and ears stay under it", () => {
  const doc = kit.newKit(768, 768, kit.USUAL_PARTS.map((u) => u.name));
  const shown = (name) => doc.parts.filter((p) => kit.shownAlone(doc, doc.parts.find((x) => x.name === name).id).has(p.id)).map((p) => p.name).sort();
  assert.deepEqual(shown("Tattoos"), ["Body", "Ears", "Face", "Tattoos"]);
  assert.deepEqual(shown("Hair"), ["Body", "Ears", "Face", "Hair"]);
  assert.deepEqual(shown("Face"), ["Body", "Ears", "Face"]);
  const eyes = doc.parts.filter((p) => p.group === "Eyes").map((p) => p.id);
  assert.ok(eyes.length > 1);
  assert.deepEqual([...kit.shownAlone(doc, eyes[0], true)].filter((id) => !kit.isBase(doc, doc.parts.find((p) => p.id === id))), eyes, "with the rest under its heading");
});

test("build is clamped to [-12, +18], eyelashes snap to the eyelids opening, and skin-aware blends lift on dark skin", async () => {
  const blend = await server.ssrLoadModule("/src/paint/blend.ts");
  assert.equal(kit.clampBuild(-50), -12);
  assert.equal(kit.clampBuild(40), 18);
  assert.equal(kit.clampBuild(7), 7);
  const doc = kit.newKit(768, 768, ["Eyelids", "Eyelashes", "Eye makeup"]);
  const opening = layerOf(doc, "Eyelids", "Cutout");
  assert.equal(layerOf(doc, "Eyelashes", "Lashes").snap, opening.id);
  assert.equal(layerOf(doc, "Eye makeup", "Makeup").exclude, opening.id);
  // Hybrid skin-ink blend lifts crimson ink slightly more on deep skin than pure multiply
  const deepPureMul = 0.2 * 0.8;
  const deepHybrid = blend.skinBlended("skin-ink", 0.2, 0.8, 1, 0.15);
  assert.ok(deepHybrid > deepPureMul, "skin-ink lifts colour on deep skin");
});
