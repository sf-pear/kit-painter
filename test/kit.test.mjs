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
    const opening = layerOf(doc, "Eyelids", "Mask");
    for (const [p, l] of [["Iris", "Iris"], ["Pupil", "Pupil"], ["Eyeball", "White"]]) assert.equal(layerOf(doc, p, l).clip, opening.id);
    const shown = kit.stackOf(doc, doc.character, "#c89068");
    assert.ok(!shown.some((x) => x.id.endsWith(opening.id)), "the opening itself is never shown");
    assert.equal(shown.filter((x) => x.clip).length, 3);
    assert.equal(kit.groupsOf(doc, doc.parts).filter((g) => g.name === "Eyes").length, 1);
  }
});
test("a layer whose mask is gone is whole; one that is painted now still masks", () => {
  const doc = usualKit(kit, 768, 768, ["Iris", "Eyelids"]);
  const gone = again({ ...doc, parts: doc.parts.filter((p) => p.name !== "Eyelids") });
  assert.equal(layerOf(gone, "Iris", "Iris").clip, undefined);
  const lids = doc.parts.find((p) => p.name === "Eyelids");
  const painted = again({ ...doc, parts: doc.parts.map((p) => (p === lids ? { ...p, layers: p.layers.map((l) => ({ ...l, mask: undefined })) } : p)) });
  assert.equal(layerOf(painted, "Iris", "Iris").clip, lids.layers.find((l) => l.mask).id);
});
test("any feature can have a mask, and any layer be shown or hidden inside a mask or a painted layer", () => {
  let doc = kit.newPart(usualKit(kit, 64, 64, ["Hair"]), "Dragon", { name: "Dragon", palette: "plain", many: true, canBeEmpty: true });
  const dragon = () => doc.parts.find((p) => p.name === "Dragon"), scales = dragon().layers[0].id, front = layerOf(doc, "Hair", "Front").id;
  doc = kit.withNewMask(kit.withNewMask(doc, dragon().id, "m1"), dragon().id, "m2");
  assert.deepEqual(dragon().layers.filter((l) => l.mask).map((l) => l.name), ["Mask", "Mask 2"]);
  assert.equal(dragon().layers.find((l) => l.id === scales).clip, undefined, "nothing is masked until it says so");
  doc = { ...doc, parts: doc.parts.map((p) => (p.id === dragon().id ? { ...p, options: [...p.options, { id: "d2", name: "Two" }], layers: p.layers.map((l) => (l.id === scales ? { ...l, clip: "m1", exclude: front } : l)) } : p)) };
  doc = again(doc);
  const first = dragon().options[0].id, hair = doc.parts.find((p) => p.name === "Hair");
  const shown = kit.stackOf(doc, { ...doc.character, picks: { ...doc.character.picks, [dragon().id]: [first, "d2"], [hair.id]: hair.options[0].id } }, "#c89068").filter((x) => x.id.endsWith(scales));
  assert.deepEqual(shown.map((x) => x.clip), [`${first}:m1`, "d2:m1"], "each option in its own mask");
  assert.deepEqual(shown.map((x) => x.exclude), Array(2).fill(`${hair.options[0].id}:${front}`));
  assert.equal(kit.withoutLayer(doc, "m1").parts.find((p) => p.name === "Dragon").layers.find((l) => l.id === scales).clip, undefined, "a mask deleted masks nothing");
  assert.ok(!kit.newPart(doc, "Iris").parts.at(-1).layers[0].clip, "a new iris isn't masked by a dragon");
});
test("blush shows inside the face it was added to, whatever that is called now", () => {
  let doc = usualKit(kit, 64, 64, ["Face"]);
  doc = kit.newPart({ ...doc, parts: doc.parts.map((p) => (p.optionName === "face shape" ? { ...p, name: "Cabeza" } : p)) }, "Blush");
  assert.equal(doc.parts.at(-1).layers[0].clip, layerOf(doc, "Cabeza", "Skin").id);
});
test("hair, eyebrows and beard are one choice of colour, and so are face, nose and lips", () => {
  const doc = usualKit(kit, 768, 768, ["Face", "Nose", "Mouth", "Facial hair", "Eyebrows", "Hair"]);
  assert.deepEqual(lists.axesOf(doc), ["skin", "hair", "lipstick"]);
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
  assert.equal(names.guessAll(now, files)[3].layer, "Mask");
});

test("what is no kit is refused, and what this one doesn't know is kept", () => {
  const doc = usualKit(kit, 768, 768, ["Face"]), file = (more) => JSON.stringify({ kit: kit.FORMAT, doc, pictures: {}, ...more });
  assert.ok(kit.readKitFile(file({})));
  assert.equal(kit.readKitFile(file({ doc: { ...doc, format: undefined } })), undefined);
  assert.equal(kit.readKitFile("{}"), undefined);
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

test("a layer that keeps its colours has a blend mode and an opacity of its own", () => {
  const doc = usualKit(kit, 64, 64, ["Tops"]), top = doc.parts[0].layers[0];
  const read = (mix) => kit.readDoc(JSON.parse(JSON.stringify({ ...doc, parts: [{ ...doc.parts[0], layers: [{ ...top, keep: true, ...mix }] }] })));
  const shown = (d) => { const x = kit.stackOf(d, d.character, "#c89068")[0]; return [x.blend, x.opacity]; };
  assert.deepEqual(shown(read({})), ["normal", 1]);
  assert.deepEqual(shown(read({ blend: "overlay", opacity: 0.4 })), ["overlay", 0.4]);
  assert.deepEqual(shown(read({ opacity: 0 })), ["normal", 0]);
  // What can't be read is left out, and the layer covers.
  assert.deepEqual(shown(read({ blend: "skin-ink", opacity: 7 })), ["normal", 1]);
  assert.ok(!("blend" in read({ blend: "skin-ink" }).parts[0].layers[0]));
  // A tattoo starts a little see-through.
  assert.equal(layerOf(usualKit(kit, 64, 64, ["Body tattoos"]), "Body tattoos", "Ink").opacity, 0.8);
});

test("a palette has one blend mode and opacity, for every layer in it", () => {
  const doc = usualKit(kit, 64, 64, ["Tops"]), top = doc.parts[0].layers[0];
  const read = (mix) => kit.readDoc(JSON.parse(JSON.stringify({ ...doc, palettes: doc.palettes.map((m) => (m.id === top.palette ? { ...m, ...mix } : m)) })));
  const shown = (d) => { const x = kit.stackOf(d, d.character, "#c89068")[0]; return [x.blend, x.opacity]; };
  assert.deepEqual(shown(read({ blend: "soft-light", opacity: 0.3 })), ["soft-light", 0.3]);
  assert.deepEqual(shown(read({ blend: "skin-makeup", opacity: 0.5 })), ["normal", 0.5]);
});

test("build is clamped to [-12, +18], and eyelashes snap to the eyelids opening", () => {
  assert.equal(kit.clampBuild(-50), -12);
  assert.equal(kit.clampBuild(40), 18);
  assert.equal(kit.clampBuild(7), 7);
  const doc = usualKit(kit, 768, 768, ["Eyelids", "Eyelashes", "Eye makeup"]);
  const opening = layerOf(doc, "Eyelids", "Mask");
  assert.equal(layerOf(doc, "Eyelashes", "Lashes").snap, opening.id);
  assert.equal(layerOf(doc, "Eye makeup", "Makeup").exclude, opening.id);
});

test("Build lists folders in its own order: kept ones first until one is moved", () => {
  const doc = usualKit(kit, 768, 768, ["Body", "Face", "Nose", "Hair"]);
  assert.equal(kit.buildOrderOf(doc)[0], "Base");
  const moved = kit.movedInBuild(doc, "Hair", -1);
  assert.deepEqual(moved.folders, doc.folders);
  assert.equal(kit.buildOrderOf(moved).indexOf("Hair"), kit.buildOrderOf(doc).indexOf("Hair") - 1);
  assert.ok(kit.buildOrderOf(kit.renamedFolder(moved, "Hair", "Hairdo")).includes("Hairdo"));
});

test("what the player can change: options, colours and switches, counted", () => {
  let doc = usualKit(kit, 768, 768, ["Face", "Hair", "Iris"]);
  const hair = doc.parts.find((p) => p.name === "Hair"), face = doc.parts.find((p) => p.name === "Face");
  // One option each, but the hair can be none. Every palette with several colours offers a choice.
  assert.deepEqual(kit.playerAxes(doc).sort(), ["eyes", "hair", "skin"]);
  assert.equal(kit.charactersOf(doc), 2 * 4 ** 3);
  doc = { ...doc, parts: doc.parts.map((p) => (p.id === hair.id ? { ...p, options: [...p.options, { id: "long", name: "Long" }] } : p)) };
  assert.equal(kit.charactersOf(doc), 3 * 4 ** 3);
  assert.ok(!kit.playerPicks(face));
  // A switch doubles it, and a layer turned off is not drawn.
  const front = hair.layers.at(-1);
  doc = { ...doc, parts: doc.parts.map((p) => (p.id === hair.id ? { ...p, layers: p.layers.map((l) => (l.id === front.id ? { ...l, optional: true } : l)) } : p)) };
  assert.equal(kit.charactersOf(doc), 6 * 4 ** 3);
  const read = again(doc), layer = layerOf(read, "Hair", "Front");
  assert.equal(layer.optional, true);
  const on = read.character, off = kit.withSwitch(on, layer.id, false), drawn = (c) => kit.stackOf(read, c, "#c89068").length;
  assert.equal(drawn(off), drawn(on) - 1);
  assert.deepEqual(again({ ...read, character: off }).character.off, [layer.id]);
  assert.equal(kit.withSwitch(off, layer.id, true).off, undefined);
});

test("a layer only one option has: drawn for it alone, copied with it, gone with it", () => {
  let doc = usualKit(kit, 768, 768, ["Face", "Hair"]);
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

test("the brush follows the active layer and colour while Grey keeps the same shade values", () => {
  const doc = usualKit(kit, 768, 768, ["Face", "Hair", "Iris"]);
  const front = layerOf(doc, "Hair", "Front"), back = layerOf(doc, "Hair", "Back");
  const iris = layerOf(doc, "Iris", "Iris");
  const grey = kit.brushRamp(doc, front, true);
  const brown = kit.brushRamp(doc, front, false);
  const blonde = lists.listFor(doc, "hair").colours.find((c) => c.name === "Blonde");
  const changed = { ...doc, character: lists.withPicked(doc, doc.character, "hair", blonde.id) };
  const coloured = kit.brushRamp(changed, front, false);
  assert.notDeepEqual(coloured, brown);
  assert.deepEqual(coloured, kit.brushRamp(changed, back, false));
  assert.deepEqual(kit.brushRamp(changed, iris, false), kit.brushRamp(doc, iris, false));
  const rendered = kit.stackOf(changed, changed.character, kit.skinOf(changed, changed.character));
  assert.deepEqual(coloured, rendered.find((x) => x.id.endsWith(front.id)).ramp);
  assert.deepEqual(kit.brushRamp(changed, front, true), grey);
  assert.deepEqual(kit.brushRamp(changed, { ...front, mask: true }, false), grey);
  for (let i = 0; i < 256; i++) assert.deepEqual([...grey.slice(i * 4, i * 4 + 3)], [i, i, i]);
});

test("swapping equipped items leaves other selections and the active drawing alone", () => {
  const p = { id: "patches", many: true, options: ["a", "b", "c"].map((id) => ({ id, name: id })) };
  const [a, b, c] = p.options;
  const before = { picks: { patches: ["a", "b"], flag: "stripes" }, colours: { thread: "gold" } };
  const after = kit.swapWorn(before, p, b, c);
  assert.deepEqual(after, { ...before, picks: { patches: ["a", "c"], flag: "stripes" } });
  assert.equal(kit.swapWorn(before, p, a, b), before);
  assert.equal(kit.swapWorn(before, p, c, a), before);
  const single = { ...p, many: false };
  assert.equal(kit.swapWorn({ picks: { patches: "a" } }, single, a, b).picks.patches, "b");
});

test("custom artwork uses the kit stack, retaining shared layers and skipping unavailable ones", () => {
  const part = { layers: [{ id: "runes", only: ["enchanted"] }, { id: "trim" }, { id: "wood" }] };
  const doc = { stack: ["wood", "trim", "runes"], layerId: "runes" };
  assert.equal(kit.artworkLayer(doc, part, { id: "enchanted" }).id, "runes");
  assert.equal(kit.artworkLayer(doc, part, { id: "plain" }).id, "trim");
  assert.equal(kit.artworkLayer({ ...doc, layerId: "wood" }, part, { id: "plain" }).id, "wood");
});

test("Layers lists only what the option being drawn is made of, and On the canvas only what is worn", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { LayersPanel, CanvasPanel } = await server.ssrLoadModule("/src/LayerLists.tsx");
  const doc = usualKit(kit, 512, 512, ["Face", "Hair"]);
  const [base, part] = doc.parts;
  base.name = "Unused part";
  base.canBeEmpty = true;
  doc.character = kit.withPick(doc.character, base.id, null);
  part.name = "Wands";
  part.options[0].name = "Oak";
  part.options.push({ id: "ash", name: "Ash" });
  part.layers[0].name = "Wood";
  part.layers[1].name = "Gem";
  part.layers[1].only = ["ash"];
  const props = { doc, part, layer: part.layers[0], option: part.options[0], folded: new Set(), unseen: new Set(), small: () => null, act: {} };
  const layers = renderToStaticMarkup(createElement(LayersPanel, props));
  assert.match(layers, /Wood/);
  assert.doesNotMatch(layers, /Gem|Unused part/);
  const worn = renderToStaticMarkup(createElement(CanvasPanel, props));
  assert.match(worn, /Wands/);
  assert.doesNotMatch(worn, /Unused part|aria-label="Base"/);
});

test("Kit's list is the order Build has: new categories last, features dragged between them", () => {
  let doc = usualKit(kit, 512, 512, ["Face", "Hair"]);
  doc = kit.withNewCategory(doc, "Tails");
  assert.equal(kit.buildOrderOf(doc).at(-1), "Tails");
  assert.equal(kit.withNewCategory(doc, " Tails "), doc);
  const palettes = doc.palettes.length;
  doc = kit.newFeature(doc, "Fox tail", "Tails");
  const tail = doc.parts.at(-1);
  assert.deepEqual([tail.name, tail.group, doc.partId], ["Fox tail", "Tails", tail.id]);
  assert.equal(doc.palettes.length, palettes);
  assert.deepEqual(kit.buildGroups(doc).at(-1).parts, [tail]);
  // To the first row: it joins the first category, and what is in front of what stays.
  const moved = kit.featureAt(doc, tail.id, 1), first = kit.buildOrderOf(doc)[0];
  assert.equal(moved.parts.find((p) => p.id === tail.id).group, first);
  assert.equal(kit.kitRows(moved)[1], tail.id);
  assert.equal(moved.stack, doc.stack);
  assert.equal(kit.featureAt(moved, tail.id, 1), moved);
  assert.equal(kit.buildOrderOf(kit.categoryAt(doc, "Tails", 0))[0], "Tails");
  // A feature starts on the palette most of its category has.
  const hair = doc.parts.find((p) => p.name === "Hair"), its = kit.categoryPalette(doc, hair.group);
  assert.equal(kit.newFeature(doc, "Fringe", hair.group).parts.at(-1).palette, its);
  assert.ok(its);
});

test("an option planned in Kit is worn by nobody, and descriptions are kept", () => {
  const doc = usualKit(kit, 64, 64, ["Face", "Hair"]), hair = doc.parts[1];
  const next = kit.withPlanned(doc, hair.id, { id: "bob", name: "Bob", about: "Short" });
  assert.equal(next.character, doc.character);
  assert.equal(again(next).parts[1].options.at(-1).about, "Short");
  assert.equal(kit.optionDrawn(next.parts[1], next.parts[1].options.at(-1), () => false), false);
});

test("a player starts with what is drawn, and chance never gives an empty option", () => {
  let doc = usualKit(kit, 64, 64, ["Face", "Hair"]);
  const face = doc.parts[0], first = face.options[0];
  doc = kit.withPlanned(doc, face.id, { id: "drawn", name: "Drawn" });
  const drawn = (key) => key.startsWith("drawn:");
  assert.equal(kit.defaultCharacter(doc, drawn).picks[face.id], "drawn");
  assert.notEqual(first.id, "drawn");
  for (let i = 0; i < 30; i++) assert.equal(kit.drawnCharacter(doc, drawn).picks[face.id], "drawn");
});

test("a layer can be turned on by itself, whatever its palette is called", () => {
  let doc = usualKit(kit, 64, 64, ["Face", "Hair"]);
  const [face, hair] = doc.parts, layer = { ...hair.layers.find((l) => !l.mask), id: "streaks", name: "Streaks", fades: true };
  doc = again({ ...doc, parts: [face, { ...hair, fades: true, layers: [...hair.layers, layer] }], stack: [...doc.stack, "streaks"] });
  const part = doc.parts[1], at = (c, id) => kit.stackOf(doc, c, "#c89068").find((x) => x.id.endsWith(`:${id}`)).opacity;
  const c = { ...doc.character, fades: {} }, other = part.layers[0].id, full = at(c, other);
  assert.equal(at(c, "streaks"), 0);
  assert.equal(at(kit.withFades(c, ["streaks"], 1), "streaks"), full);
  const half = kit.withFades(c, [part.id, "streaks"], 0.5);
  assert.equal(at(half, other), full * 0.5);
  assert.equal(at(half, "streaks"), full * 0.25);
  assert.deepEqual(kit.fadeIds(part, (l) => l.id === "streaks"), [part.id, "streaks"]);
});

test("a new option has the layers and masks every option has, not those of one option", () => {
  let doc = kit.newPart(kit.blankKit(512, 512, "K"), "Dragon", { name: "Dragon", palette: "", many: false, canBeEmpty: false });
  const dragon = () => doc.parts.find((p) => p.name === "Dragon"), first = dragon().options[0].id, scales = dragon().layers[0].id;
  doc = kit.withNewLayer(kit.withNewMask(doc, dragon().id, "m"), dragon().id, "horns", "Horns", first);
  doc = kit.withBlankOption(doc, dragon().id, { id: "two", name: "Two" });
  assert.deepEqual(kit.layersOf(dragon(), dragon().options[1]).map((l) => l.id), [scales, "m"]);
  assert.equal(doc.layerId, scales, "a mask isn't what is drawn first");
  assert.deepEqual(kit.layersOf(dragon(), dragon().options[0]).map((l) => l.id), [scales, "m", "horns"]);
});

test("two features given one palette have one colour", () => {
  let doc = kit.newPart(kit.blankKit(512, 512, "K"), "Wing", { name: "Wing", palette: "", many: false, canBeEmpty: false });
  const palette = lists.newPalette("scale", "Scale"), [a, b] = doc.parts;
  doc = { ...doc, palettes: [...doc.palettes, palette] };
  doc = lists.withFeaturePalette(lists.withFeaturePalette(doc, a.id, "scale"), b.id, "scale");
  assert.deepEqual(doc.character.links, [[a.id, b.id]]);
});

test("a layer can be left off, or that with an opacity, apart from its feature", () => {
  const doc = usualKit(kit, 512, 512, ["Mouth"]), lipstick = (d) => layerOf(d, "Mouth", "Lipstick");
  const off = kit.withLayerInBuild(doc, lipstick(doc).id, "none");
  assert.deepEqual([lipstick(off).optional, lipstick(off).fades], [true, undefined]);
  const both = kit.withLayerInBuild(off, lipstick(doc).id, "opacity");
  assert.deepEqual([lipstick(both).optional, lipstick(both).fades], [undefined, true]);
  const always = kit.withLayerInBuild(both, lipstick(doc).id, undefined);
  assert.deepEqual([lipstick(always).optional, lipstick(always).fades], [undefined, undefined]);
  assert.ok(!layerOf(both, "Mouth", "Lips").fades, "the lips stay as they were");
  const mouth = (d) => d.parts.find((p) => p.name === "Mouth"), whole = { ...off, parts: off.parts.map((p) => (p === mouth(off) ? { ...p, fades: true } : p)) };
  assert.ok(!mouth(kit.withLayerInBuild(whole, lipstick(doc).id, "opacity")).fades, "the opacity is the lipstick's, not the whole mouth's");
});

test("a body tattoo shows only on the body", () => {
  const made = usualKit(kit, 512, 512, ["Body", "Body tattoos"]);
  assert.equal(layerOf(made, "Body tattoos", "Ink").clip, layerOf(made, "Body", "Skin").id);
  const { doc } = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8"));
  assert.equal(layerOf(doc, "Body tattoos", "Ink").clip, layerOf(doc, "Body", "Skin").id);
});

test("a layer can be used as a mask, and be a layer again", () => {
  const doc = usualKit(kit, 512, 512, ["Mouth", "Eyelids", "Eyelashes"]), lipstick = (d) => layerOf(d, "Mouth", "Lipstick"), mouth = (d) => d.parts.find((p) => p.name === "Mouth");
  const cut = { ...doc, parts: doc.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.name === "Lipstick" ? { ...l, clip: layerOf(doc, "Mouth", "Lips").id } : l)) })) };
  const on = kit.withMask(cut, lipstick(doc).id, true);
  assert.deepEqual([lipstick(on).mask, lipstick(on).clip], [true, undefined]);
  assert.equal(lists.materialOf(on, lipstick(on)).id, "plain");
  assert.ok(!kit.canBeMask(mouth(on), layerOf(on, "Mouth", "Lips")), "something of the mouth still shows");
  const back = kit.withMask(on, lipstick(doc).id, false);
  assert.equal(lipstick(back).mask, undefined);
  assert.equal(lists.materialOf(back, lipstick(back)).id, lists.materialOf(doc, lipstick(doc)).id, "it has its palette back");
  const lids = layerOf(doc, "Eyelids", "Mask"), lash = (d) => layerOf(d, "Eyelashes", "Lashes");
  assert.equal(lash(doc).snap, lids.id);
  assert.equal(lash(kit.withMask(doc, lids.id, false)).snap, undefined, "only a mask is followed");
});
