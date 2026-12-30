import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, ramp, tuning, bake, images, godot;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const load = (path) => server.ssrLoadModule(path);
  kit = await load("/src/kit.ts"); lists = await load("/src/lists.ts"); ramp = await load("/src/paint/ramp.ts"); tuning = await load("/src/paint/tuning.ts");
  bake = await load("/src/bake.ts"); images = await load("/src/export-images.ts"); godot = await load("/src/export.ts");
});
after(() => server.close());

const material = (id) => ramp.DEFAULT_MATERIALS.find((m) => m.id === id);
const of = (m, hex = "#8a5a3c", id) => ramp.rampOf(m, hex, id);
const at = (r, place) => [...r.subarray(Math.round(place * 255) * 4, Math.round(place * 255) * 4 + 3)];
const sum = (c) => c[0] + c[1] + c[2];
const sample = () => kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
const tune = (doc, id, ...change) => ({ ...doc, palettes: doc.palettes.map((m) => (m.id === id ? tuning.withChange(m, ...change) : m)) });
const again = (doc) => kit.readDoc(JSON.parse(JSON.stringify(doc)));

test("untouched, every material looks as it did before there was tuning", () => {
  // Taken from the ramps of the version before it, byte for byte.
  const h = createHash("sha256");
  // Makeup had one colour then; it has shades since. The palettes made from another came later.
  for (const m of ramp.DEFAULT_MATERIALS.filter((x) => x.id !== "makeup" && !x.from)) for (const c of ["#f4d8c8", "#c89068", "#8a5a3c", "#45271b", "#242026", "#9e4324", "#3c8c5c", "#ffffff", "#000000", "#5a3d66"]) h.update(of(m, c));
  assert.equal(h.digest("hex"), "472eda13202ce6ac64c33b477c6352a132b5bd9b9c00ca4685fc5f0183de79ba");
});
test("makeup has shades, and its own colour is just the one picked", () => {
  const m = material("makeup"), r = of(m, "#a65152");
  assert.deepEqual(ramp.placesOf(m).map((p) => p.place), [...ramp.PLACES]);
  assert.deepEqual(at(r, m.base), [0xa6, 0x51, 0x52]);
  assert.ok(sum(at(r, 0.28)) < sum(at(r, m.base)) - 60 && sum(at(r, 0.84)) > sum(at(r, m.base)) + 40);
});
test("places are in order, five on skin, and the base is where the picked colour is", () => {
  assert.deepEqual(ramp.placesOf(material("skin")).map((p) => p.place), [...ramp.PLACES]);
  for (const m of ramp.DEFAULT_MATERIALS) { const places = ramp.placesOf(m); assert.deepEqual(places.map((p) => p.place), ramp.PLACES.filter((p) => places.some((x) => x.place === p)), m.id); }
  assert.deepEqual(ramp.placesOf(material("ink")).map((p) => p.place), ["base"]);
});
test("a change is strongest at its place, fades to the next ones, and leaves the rest alone", () => {
  const skin = material("skin"), was = of(skin), is = of(tuning.withChange(skin, undefined, "core", "value", 1));
  const more = (v) => sum(at(is, v)) - sum(at(was, v));
  assert.ok(more(0.55) > 60 && more(0.7) > 5 && more(0.7) < more(0.55) && more(0.32) > 5, "Line and the point between move with it");
  for (const v of [0, 0.79, 0.86, 0.94, 1]) assert.ok(Math.abs(more(v)) <= 3, `${v}`);
});
test("Base changes only what is round it, and the ends go on past the last places", () => {
  const skin = material("skin"), was = of(skin);
  const base = of(tuning.withChange(skin, undefined, "base", "value", -1));
  assert.ok(sum(at(base, 0.86)) < sum(at(was, 0.86)) - 60);
  assert.deepEqual(at(base, 0.55), at(was, 0.55));
  const high = of(tuning.withChange(skin, undefined, "highlight", "temperature", -1));
  assert.deepEqual(at(high, 0.94), at(high, 1));
  assert.notDeepEqual(at(high, 1), at(was, 1));
});
test("each slider does what it says, on every material and place", () => {
  for (const m of ramp.DEFAULT_MATERIALS) for (const { place, at: v } of ramp.placesOf(m)) {
    // White, black and greys have nowhere to go some ways: a middle colour, and not the darkest place.
    if (place === "occlusion" || m.id === "ink") continue;
    const go = (slider, to) => at(of(tuning.withChange(m, undefined, place, slider, to)), v), spread = (c) => Math.max(...c) - Math.min(...c), warm = (c) => c[0] - c[2];
    assert.ok(sum(go("value", -1)) < sum(go("value", 0)), `${m.id} ${place} value`);
    assert.ok(sum(go("value", 1)) >= sum(go("value", 0)), `${m.id} ${place} value up`);
    assert.ok(spread(go("saturation", -1)) <= 2, `${m.id} ${place} grey`);
    assert.ok(warm(go("temperature", 1)) > warm(go("temperature", -1)), `${m.id} ${place} temperature`);
  }
});
test("a warm shadow on dark skin is warm, not red", () => {
  const [r, g, b] = at(of(tuning.withChange(material("skin"), undefined, "core", "temperature", 1), "#45271b"), 0.55);
  assert.ok(g > r * 0.3 && g > b, `${r} ${g} ${b}`);
});
test("the white catchlight in an iris is nobody's to tune", () => {
  assert.deepEqual(at(of(tuning.withChange(material("eyes"), undefined, "highlight", "value", -1)), 1), [255, 255, 255]);
});
test("one colour is tuned on top of all of them, and a later change to all still reaches it", () => {
  let m = tuning.withChange(material("skin"), "deep", "core", "value", 0.5);
  assert.deepEqual(of(m, "#f4d8c8", "pale"), of(material("skin"), "#f4d8c8"), "the others stay");
  const one = at(of(m, "#45271b", "deep"), 0.55);
  assert.ok(sum(one) > sum(at(of(material("skin"), "#45271b"), 0.55)));
  m = tuning.withChange(m, undefined, "core", "value", 0.3);
  assert.ok(sum(at(of(m, "#45271b", "deep"), 0.55)) > sum(one));
  assert.deepEqual(of(m, "#45271b", "deep"), of(tuning.withChange(material("skin"), undefined, "core", "value", 0.8), "#45271b"), "the two add up");
  // Two colours that look the same are still two.
  assert.notDeepEqual(of(m, "#45271b", "deep"), of(m, "#45271b", "other"));
});
test("clearing a tuned colour makes it the same as the others; taking it all back leaves nothing", () => {
  const skin = material("skin"), shared = tuning.withChange(skin, undefined, "base", "saturation", 0.4);
  const tuned = tuning.withChange(shared, "deep", "halftone", "temperature", -0.6);
  assert.ok(tuning.isTuned(tuned, "deep") && !tuning.isTuned(tuned, "pale"));
  const cleared = tuning.untuned(tuned, "deep");
  assert.ok(!tuning.isTuned(cleared, "deep"));
  assert.deepEqual(cleared, shared);
  assert.deepEqual(tuning.untuned(cleared, undefined), skin);
  assert.deepEqual(tuning.withChange(tuning.withChange(skin, undefined, "core", "value", 0.4), undefined, "core", "value", 0), skin);
});
test("tuning is kept in the kit, and nonsense in it isn't", () => {
  const doc = tune(tune(sample(), "skin", undefined, "core", "value", 0.25), "skin", "deep", "base", "temperature", -1);
  const skin = (d) => d.palettes.find((m) => m.id === "skin");
  assert.deepEqual(skin(again(doc)), skin(doc));
  const odd = again({ ...doc, palettes: doc.palettes.map((m) => (m.id === "skin" ? { ...m, tune: { all: { core: { value: 9, saturation: "x" }, nowhere: { value: 1 }, base: {} }, colours: { deep: 3 } } } : m)) });
  assert.deepEqual(skin(odd).tune, { all: { core: { value: 1, saturation: 0, temperature: 0 } } });
});
test("a copy of a colour, or a list of a layer's own, is tuned as the first; a deleted colour leaves nothing", () => {
  let doc = tune(sample(), "skin", "deep", "core", "value", 0.5);
  const skin = (d) => d.palettes.find((m) => m.id === "skin");
  assert.deepEqual(skin(lists.withCopy(doc, "skin", "deep", { id: "deep2", name: "Deep 2" })).tune.colours.deep2, skin(doc).tune.colours.deep);
  const gone = lists.withoutColour(doc, "skin", "deep", "brown");
  assert.equal(skin(gone).tune, undefined);
  assert.deepEqual(skin(lists.steppedBack(gone, gone, doc)), skin(doc), "undo brings it back");
  const layer = doc.parts.flatMap((p) => p.layers).find((l) => !l.keep && !l.mask && lists.hasOwnColour(doc, l));
  const [first] = lists.listFor(doc, layer.id).colours;
  doc = tune(doc, layer.palette, first.id, "base", "value", 0.5);
  const own = lists.withOwnPalette(doc, layer, "mine", "Mine"), mine = own.parts.flatMap((p) => p.layers).find((l) => l.id === layer.id);
  assert.deepEqual(lists.layerRamp(own, own.character, mine), lists.layerRamp(doc, doc.character, layer));
  assert.ok(own.palettes.find((m) => m.id === "mine").tune.colours["mine-1"]);
});
test("undoing a change to a material leaves the other materials as they are now", () => {
  const before = sample(), after = tune(before, "skin", undefined, "core", "value", 1), now = tune(after, "hair", undefined, "base", "value", 1);
  const back = lists.steppedBack(now, after, before);
  assert.equal(back.palettes.find((m) => m.id === "skin"), before.palettes.find((m) => m.id === "skin"));
  assert.equal(back.palettes.find((m) => m.id === "hair"), now.palettes.find((m) => m.id === "hair"));
});
test("moving a point takes its place along; taking it out leaves the place", () => {
  const skin = material("skin"), i = skin.steps.findIndex((s) => s.at === 0.55), moved = tuning.moveStep(skin, i, 0.5);
  assert.equal(moved.places.core, 0.5);
  assert.equal(tuning.removeStep(skin, i).places.core, 0.55);
  assert.equal(tuning.moveStep(skin, skin.steps.findIndex((s) => s.at === 0.86), 0.84).base, 0.84);
});

test("a place is dragged with its colour, for every material: what is on both sides is spread, and places never cross", () => {
  for (const m of ramp.DEFAULT_MATERIALS) for (const { place, at: was } of ramp.placesOf(m)) for (const to of [-1, was - 0.07, was + 0.05, 2]) {
    const moved = tuning.movePlace(m, place, to), now = ramp.placesOf(moved), here = now.find((p) => p.place === place).at, name = `${m.id} ${place} to ${to}`;
    assert.deepEqual(now.map((p) => p.place), ramp.placesOf(m).map((p) => p.place), name);
    assert.ok(moved.steps.every((s, i) => s.at >= 0 && s.at <= 1 && (!i || s.at > moved.steps[i - 1].at)), name);
    for (const p of now) if (p.place !== place) assert.equal(p.at, ramp.placesOf(m).find((x) => x.place === p.place).at, name);
    // Ink's Base lies between two fixed points: only the mark moves.
    if (m.steps.some((s) => Math.abs(s.at - was) < 1e-6)) assert.ok(at(of(moved), here).every((v, i) => Math.abs(v - at(of(m), was)[i]) <= 12), `${name}: ${at(of(m), was)} is ${at(of(moved), here)}`);
  }
});
test("dragged away and back in one go, a place leaves the ramp as it was; its tuning goes along", () => {
  const skin = material("skin"), away = tuning.movePlace(skin, "core", 0.4), back = tuning.movePlace(away, "core", 0.55);
  assert.ok(of(back).every((v, i) => Math.abs(v - of(skin)[i]) <= 1));
  const t = tuning.withChange(skin, undefined, "core", "value", 1);
  assert.ok(at(of(tuning.movePlace(t, "core", 0.4)), 0.4).every((v, i) => Math.abs(v - at(of(t), 0.55)[i]) <= 4));
});

/** A kit tuned for all and for one, on a material of every kind of source. */
const tuned = () => {
  let doc = sample();
  for (const [i, m] of doc.palettes.entries()) {
    const places = ramp.placesOf(m), { place } = places[i % places.length], one = lists.coloursFor(doc, m)[1]?.colour.id;
    doc = tune(doc, m.id, undefined, place, "value", 0.6);
    doc = tune(doc, m.id, undefined, "base", "temperature", -0.5);
    if (one) doc = tune(doc, m.id, one, "base", "saturation", 0.8);
  }
  return doc;
};
/** Everyone the kit can show: each colour of each layer that has a choice, on someone. */
const inEach = (doc, layer) => { const axis = lists.axisOf(doc, layer); return axis ? lists.listFor(doc, axis).colours.map((c) => ({ colour: c, character: lists.withColour(doc.character, axis, c.id) })) : [{ character: doc.character }]; };
const drawn = (doc) => doc.parts.flatMap((p) => p.layers).filter((l) => !l.mask && !l.keep);

test("the Godot ramps are the ones the app shows, tuned for all and for one", () => {
  for (const doc of [sample(), tuned()]) {
    const { ramps, rampFile } = godot.rampsFor(doc);
    for (const layer of drawn(doc)) for (const { colour, character } of inEach(doc, layer)) {
      const m = kit.materialOf(doc, layer);
      assert.deepEqual(ramps.get(rampFile(m, colour)), lists.layerRamp(doc, character, layer), `${m.id} ${colour?.name}`);
    }
  }
});
test("the coloured pictures have the app's colours, tuned for all and for one", () => {
  // Every grey once: what comes out is the ramp.
  const greys = () => { const data = new Uint8ClampedArray(256 * 4); for (let g = 0; g < 256; g++) data.set([g, g, g, 255], g * 4); return { data, width: 256, height: 1 }; };
  const painting = { w: 256, h: 1, has: () => true, layer: () => ({ bounds: () => ({ x: 0, y: 0, w: 256, h: 1 }), snapshot: greys }) };
  const doc = { ...tuned(), levels: undefined };
  const { pictures } = images.planPngs(doc, painting);
  let seen = 0;
  for (const layer of drawn(doc)) for (const { colour, character } of inEach(doc, layer)) {
    const m = kit.materialOf(doc, layer), want = lists.layerRamp(doc, character, layer);
    const job = [...pictures.values()].find((p) => p.layer.id === layer.id && p.shade?.id === colour?.id);
    assert.ok(job, layer.id);
    const got = bake.coloured(doc, painting, job.key, m, job.shade, false).data;
    assert.deepEqual([...got], [...want], `${m.id} ${colour?.name}`);
    // The same colour as the picture for one character: Picrew, PSD and the flat picture.
    assert.deepEqual([...bake.coloured(doc, painting, job.key, m, bake.shadeNow(doc, layer, character), false).data], [...want]);
    seen++;
  }
  assert.ok(seen > 40);
});
test("the exports follow a palette's two settings as the app does", () => {
  const base = sample();
  const kits = {
    "hair, a colour for each layer": lists.withEach(base, "hair", true),
    "brows with colours of their own": lists.withColoursFrom(base, "brows", "own"),
    "lipstick following hair": lists.withColoursFrom(base, "lipstick", "hair"),
    "whites with one look": lists.withColoursFrom(base, "whites", "none"),
    "makeup, one colour for the whole character": lists.withEach(base, "makeup", false),
  };
  const greys = () => { const data = new Uint8ClampedArray(256 * 4); for (let g = 0; g < 256; g++) data.set([g, g, g, 255], g * 4); return { data, width: 256, height: 1 }; };
  const painting = { w: 256, h: 1, has: () => true, layer: () => ({ bounds: () => ({ x: 0, y: 0, w: 256, h: 1 }), snapshot: greys }) };
  for (const [what, doc] of Object.entries(kits)) {
    assert.notEqual(doc, base, what);
    const { ramps, rampFile } = godot.rampsFor(doc), { pictures } = images.planPngs(doc, painting);
    for (const layer of drawn(doc)) {
      const m = kit.materialOf(doc, layer), all = inEach(doc, layer);
      for (const { colour, character } of all) assert.deepEqual(ramps.get(rampFile(m, colour)), lists.layerRamp(doc, character, layer), `${what}: Godot, ${m.id} ${colour?.name}`);
      // As many coloured pictures of a layer as it has colours in the app, by the same ids.
      const made = [...pictures.values()].filter((j) => j.layer.id === layer.id).map((j) => j.shade?.id);
      assert.deepEqual([...new Set(made)].sort(), [...new Set(all.map((x) => x.colour?.id))].sort(), `${what}: pictures of ${layer.id}`);
    }
  }
});
