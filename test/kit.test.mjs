import { usualKit } from "./usual-kit.mjs";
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
  const made = usualKit(kit, 768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  let late = usualKit(kit, 768, 768, ["Face"]);
  for (const n of ["Eyelids", "Iris", "Pupil", "Eyeball"]) late = kit.newPart(late, n);
  for (const doc of [made, late]) {
    const opening = layerOf(doc, "Eyelids", "Cutout");
    for (const [p, l] of [["Iris", "Iris"], ["Pupil", "Pupil"], ["Eyeball", "White"]]) assert.equal(layerOf(doc, p, l).clip, opening.id);
    const shown = kit.stackOf(doc, doc.character, "#c89068");
    assert.ok(!shown.some((x) => x.id.endsWith(opening.id)), "the opening itself is never shown");
    assert.equal(shown.filter((x) => x.clip).length, 3);
    assert.equal(kit.groupsOf(doc, doc.parts).filter((g) => g.name === "Eyes").length, 1);
  }
});
test("a layer whose opening is gone, or no opening any more, is whole", () => {
  const doc = usualKit(kit, 768, 768, ["Iris", "Eyelids"]);
  const gone = again({ ...doc, parts: doc.parts.filter((p) => p.name !== "Eyelids") });
  assert.equal(layerOf(gone, "Iris", "Iris").clip, undefined);
  const lids = doc.parts.find((p) => p.name === "Eyelids");
  const painted = again({ ...doc, parts: doc.parts.map((p) => (p === lids ? { ...p, layers: p.layers.map((l) => ({ ...l, mask: undefined })) } : p)) });
  assert.equal(layerOf(painted, "Iris", "Iris").clip, undefined);
});
test("a beard follows the hair until it has its own colour", () => {
  const doc = usualKit(kit, 768, 768, ["Facial hair", "Hair"]);
  const ramp = (c) => kit.stackOf(doc, { ...doc.character, colours: c }, "#c89068").find((x) => x.id.endsWith(layerOf(doc, "Facial hair", "Hair").id)).ramp;
  const [one, two] = lists.listFor(doc, "hair").colours.map((c) => c.id);
  assert.deepEqual(ramp({ hair: one }), ramp({ hair: two, beard: one }));
  assert.notDeepEqual(ramp({ hair: two }), ramp({ hair: two, beard: one }));
});
test("random characters have matching hair, eyebrows and beard", () => {
  const doc = usualKit(kit, 768, 768, ["Facial hair", "Eyebrows", "Hair", "Freckles and marks"]);
  for (let i = 0; i < 40; i++) { const c = kit.randomCharacter(doc); assert.ok(c.colours.hair); assert.equal(c.colours.brows, undefined); assert.equal(c.colours.beard, undefined); }
});
test("a part that fades shows as strongly as the character says, and that is kept", () => {
  const doc = usualKit(kit, 768, 768, ["Freckles and marks"]), part = doc.parts[0];
  const c = kit.wearingOnly({ ...doc.character, fades: { [part.id]: 0.5 } }, part, part.options[0].id);
  const full = kit.stackOf(doc, { ...c, fades: undefined }, "#c89068")[0].opacity;
  assert.equal(kit.stackOf(doc, c, "#c89068")[0].opacity, full * 0.5);
  assert.deepEqual(again({ ...doc, character: c }).character.fades, { [part.id]: 0.5 });
});
test("the sample kit is whole: every option has its drawings, every cut its opening", () => {
  const file = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8"));
  assert.deepEqual(kit.pictureKeys(file.doc).filter((k) => !file.pictures[k]), []);
  assert.deepEqual(Object.keys(file.pictures).filter((k) => !kit.pictureKeys(file.doc).includes(k)), []);
  for (const p of file.doc.parts) for (const l of p.layers) if (["Eyeball", "Iris", "Pupil", "Eye shine"].includes(p.name)) assert.ok(kit.openingOf(file.doc, l));
});
test("file names find the eye's parts, whatever they are called", () => {
  const now = usualKit(kit, 768, 768, ["Iris", "Pupil", "Eyeball", "Eyelids"]);
  const files = ["iris_blue.png", "pupil_slit.png", "sclera_red.png", "lid_hooded_mask.png", "lid_hooded_lids.png"];
  assert.deepEqual(names.guessAll(now, files).map((g) => g.part), ["Iris", "Pupil", "Eyeball", "Eyelids", "Eyelids"]);
  assert.equal(names.guessAll(now, files)[3].layer, "Cutout");
});

test("a kit of another format is refused, and what this one doesn't know is kept", () => {
  const doc = usualKit(kit, 768, 768, ["Face"]), file = (more) => JSON.stringify({ kit: kit.FORMAT, doc, pictures: {}, ...more });
  for (const format of [kit.FORMAT + 1, kit.FORMAT - 1, undefined]) assert.equal(kit.readKitFile(file({ doc: { ...doc, format } })), "other");
  assert.equal(kit.readKitFile("{}"), undefined);
  assert.equal(kit.readDoc({ ...doc, format: kit.FORMAT + 1 }), undefined);
  const more = again({ ...doc, rules: [1], character: { ...doc.character, sliders: { a: 2 } }, palettes: doc.palettes.map((m) => ({ ...m, glow: 1 })), parts: doc.parts.map((p) => ({ ...p, odds: "rare" })) });
  assert.deepEqual([more.rules, more.character.sliders, more.palettes[0].glow, more.parts[0].odds], [[1], { a: 2 }, 1, "rare"]);
});

test("a layer that keeps its colours has no colour choice or material, and goes back as it was", () => {
  const doc = usualKit(kit, 64, 64, ["Face", "Tops"]), top = doc.parts[1].layers[0];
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

test("a kept layer sits with one of the kit's blends, which is tuned for all its layers", () => {
  const doc = kit.withKeep(usualKit(kit, 64, 64, ["Tops"]), {}), top = doc.parts[0].layers[0];
  const with_ = (blendId, blends = doc.blends) => kit.readDoc(JSON.parse(JSON.stringify({ ...doc, blends, parts: [{ ...doc.parts[0], layers: [{ ...top, keep: true, blendId }] }] })));
  const shown = (d) => { const x = kit.stackOf(d, d.character, "#c89068")[0]; return [x.blend, x.opacity]; };
  assert.deepEqual(doc.blends.map((b) => b.name), ["Tattoo"]);
  assert.deepEqual(shown(with_("tattoo")), ["skin-ink", 1]);
  assert.deepEqual(shown(with_(undefined)), ["normal", 1]);
  // Tuned once, shown everywhere it is used; nonsense is left out and the layer covers again.
  assert.deepEqual(shown(with_("tattoo", [{ id: "tattoo", name: "Tattoo", blend: "overlay", opacity: 0.4 }])), ["overlay", 0.4]);
  assert.deepEqual(shown(with_("tattoo", [{ id: "tattoo", name: "Tattoo", blend: "nonsense", opacity: 7 }])), ["normal", 1]);
  const more = kit.withNewBlend(with_("tattoo"), "b2", doc.blends[0]);
  assert.deepEqual(more.blends[1], { id: "b2", name: "Blend", blend: "skin-ink", opacity: 1 });
  const gone = kit.withoutBlend(more, "tattoo");
  assert.deepEqual([gone.blends.length, gone.parts[0].layers[0].blendId], [1, undefined]);
});

test("build is clamped to [-12, +18], eyelashes snap to the eyelids opening, and skin-aware blends lift on dark skin", async () => {
  const blend = await server.ssrLoadModule("/src/paint/blend.ts");
  assert.equal(kit.clampBuild(-50), -12);
  assert.equal(kit.clampBuild(40), 18);
  assert.equal(kit.clampBuild(7), 7);
  const doc = usualKit(kit, 768, 768, ["Eyelids", "Eyelashes", "Eye makeup"]);
  const opening = layerOf(doc, "Eyelids", "Cutout");
  assert.equal(layerOf(doc, "Eyelashes", "Lashes").snap, opening.id);
  assert.equal(layerOf(doc, "Eye makeup", "Makeup").exclude, opening.id);
  // Hybrid skin-ink blend lifts crimson ink slightly more on deep skin than pure multiply
  const deepPureMul = 0.2 * 0.8;
  const deepHybrid = blend.skinBlended("skin-ink", 0.2, 0.8, 1, 0.15);
  assert.ok(deepHybrid > deepPureMul, "skin-ink lifts colour on deep skin");
});

test("Build lists folders in its own order: kept ones first until one is moved", () => {
  const doc = usualKit(kit, 768, 768, ["Body", "Face", "Nose", "Hair"]);
  assert.equal(kit.buildOrderOf(doc)[0], "Base");
  const moved = kit.movedInBuild(doc, "Hair", -1);
  assert.deepEqual(moved.folders, doc.folders);
  assert.equal(kit.buildOrderOf(moved).indexOf("Hair"), kit.buildOrderOf(doc).indexOf("Hair") - 1);
  assert.ok(kit.buildOrderOf(kit.renamedFolder(moved, "Hair", "Hairdo")).includes("Hairdo"));
});

test("a new kit has the simple parts ticked, and only the palettes they use", () => {
  const doc = kit.newKit(768, 768, ["Face", "Hair", "Eyes", "Nose", "Mouth"]);
  assert.deepEqual(doc.parts.map((p) => p.name), ["Face", "Eyes", "Nose", "Mouth", "Hair"]);
  assert.deepEqual(doc.parts.find((p) => p.name === "Eyes").layers.map((l) => l.name), ["White", "Iris", "Pupil"]);
  assert.deepEqual(doc.palettes.map((m) => m.id).sort(), ["eyes", "hair", "lips", "pupil", "shadow", "skin", "whites"]);
  assert.ok(!doc.parts.some((p) => p.canBeEmpty));
  assert.deepEqual(kit.buildOrderOf(doc), ["Base", "Face", "Hair"]);
  assert.ok(again(doc));
  // Hair alone: nothing needs a skin.
  const hair = kit.newKit(768, 768, ["Hair"]);
  assert.deepEqual(hair.palettes.map((m) => m.id), ["hair"]);
  assert.ok(kit.stackOf(hair, hair.character, kit.skinOf(hair, hair.character)).length >= 0);
});

test("what the player can change: options, colours and switches, counted", () => {
  let doc = kit.newKit(768, 768, ["Face", "Hair", "Eyes", "Nose", "Mouth"]);
  const hair = doc.parts.find((p) => p.name === "Hair"), face = doc.parts.find((p) => p.name === "Face");
  // One option each: only the colours count. Skin, hair and iris are the player's; eye white and pupil are not.
  assert.deepEqual(kit.playerAxes(doc).sort(), ["eyes", "hair", "skin"]);
  assert.equal(kit.charactersOf(doc), 4 * 4 * 4);
  doc = { ...doc, palettes: doc.palettes.map((m) => (m.id === "skin" ? { ...m, player: false } : m)), parts: doc.parts.map((p) => (p.id === hair.id ? { ...p, options: [...p.options, { id: "long", name: "Long" }] } : p)) };
  assert.equal(kit.charactersOf(doc), 2 * 4 * 4);
  assert.ok(!kit.playerPicks(face));
  // A switch doubles it, and a layer turned off is not drawn.
  const front = hair.layers.at(-1);
  doc = { ...doc, parts: doc.parts.map((p) => (p.id === hair.id ? { ...p, layers: p.layers.map((l) => (l.id === front.id ? { ...l, optional: true } : l)) } : p)) };
  assert.equal(kit.charactersOf(doc), 64);
  const read = again(doc), layer = layerOf(read, "Hair", "Front");
  assert.equal(layer.optional, true);
  assert.equal(read.palettes.find((m) => m.id === "skin").player, false);
  const on = read.character, off = kit.withSwitch(on, layer.id, false), drawn = (c) => kit.stackOf(read, c, "#c89068").length;
  assert.equal(drawn(off), drawn(on) - 1);
  assert.deepEqual(again({ ...read, character: off }).character.off, [layer.id]);
  assert.equal(kit.withSwitch(off, layer.id, true).off, undefined);
});

test("a layer only one option has: drawn for it alone, copied with it, gone with it", () => {
  let doc = kit.newKit(768, 768, ["Face", "Hair"]);
  const hair = doc.parts.find((p) => p.name === "Hair"), short = hair.options[0];
  doc = { ...doc, parts: doc.parts.map((p) => (p.id === hair.id ? { ...p, options: [...p.options, { id: "long", name: "Long" }] } : p)) };
  doc = kit.withNewLayer(doc, hair.id, "clip", "Hair clip", short.id);
  const part = () => doc.parts.find((p) => p.id === hair.id), clip = () => part().layers.find((l) => l.id === "clip");
  assert.deepEqual(clip().only, [short.id]);
  assert.equal(clip().palette, "hair");
  assert.equal(doc.stack.at(-1), "clip");
  assert.ok(kit.pictureKeys(doc).includes(`${short.id}:clip`) && !kit.pictureKeys(doc).includes("long:clip"));
  const drawn = (id) => kit.stackOf(doc, kit.withPick(doc.character, hair.id, id), "#c89068").map((l) => l.id);
  assert.ok(drawn(short.id).includes(`${short.id}:clip`));
  assert.ok(!drawn("long").some((id) => id.endsWith(":clip")));
  assert.deepEqual(again(doc).parts.find((p) => p.id === hair.id).layers.find((l) => l.id === "clip").only, [short.id]);
  doc = kit.withoutOption(doc, hair.id, short.id);
  assert.ok(!clip() && !doc.stack.includes("clip"));
  assert.deepEqual(part().options.map((o) => o.id), ["long"]);
});
