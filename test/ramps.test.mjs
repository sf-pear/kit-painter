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

test("untouched, every palette looks as it did when its shades became a list", () => {
  // Taken once, when the halftones between two points became shades of their own: at most 4 of 255 from the ramps before.
  const h = createHash("sha256");
  for (const m of ramp.DEFAULT_MATERIALS) for (const c of ["#f4d8c8", "#c89068", "#8a5a3c", "#45271b", "#242026", "#9e4324", "#3c8c5c", "#ffffff", "#000000", "#5a3d66"]) h.update(of(m, c));
  assert.equal(h.digest("hex"), "7b031294e9b03bf3a297e76e3d5893eec6580093ac0a36cf42cba2bb9a4e627b");
});
test("a palette is 2 to 9 shades, dark to light, each with an id; Base is one of them and is the picked colour", () => {
  for (const m of ramp.DEFAULT_MATERIALS) {
    assert.ok(m.shades.length >= ramp.MIN_SHADES && m.shades.length <= ramp.MAX_SHADES, m.id);
    assert.ok(m.shades.every((s, i) => s.at >= 0 && s.at <= 1 && (!i || s.at > m.shades[i - 1].at)), `${m.id} in order`);
    assert.equal(new Set(m.shades.map((s) => s.id)).size, m.shades.length, `${m.id} ids`);
    assert.ok(m.shades.some((s) => s.id === m.base), `${m.id} base`);
    assert.ok(!("steps" in m) && !("places" in m) && !("multiply" in m), m.id);
  }
  assert.deepEqual(material("skin").shades.map((s) => s.id), ["occlusion", "line", "core", "shadow", "halftone", "base", "highlight"]);
  assert.deepEqual(material("ink").shades.map((s) => [s.id, s.at]), [["black", 0], ["base", 0.2], ["white", 1]]);
  assert.equal(ramp.blendOf(material("ink")), "multiply");
  assert.equal(ramp.baseAt(material("skin")), 0.86);
  for (const id of ["skin", "hair", "eyes", "fabric", "blush"]) assert.deepEqual(at(of(material(id), "#a65152"), ramp.baseAt(material(id))), [0xa6, 0x51, 0x52], id);
  const m = material("blush"), r = of(m, "#a65152");
  assert.ok(sum(at(r, 0.28)) < sum(at(r, 0.6)) - 60 && sum(at(r, 0.84)) > sum(at(r, 0.6)) + 40);
});
test("a change is on its shade: it fades to the shades beside it, and they stay as they were", () => {
  const skin = material("skin"), was = of(skin), is = of(tuning.withChange(skin, undefined, "core", "value", 1));
  const more = (v) => sum(at(is, v)) - sum(at(was, v));
  assert.ok(more(0.55) > 60 && more(0.62) > 5 && more(0.62) < more(0.55) && more(0.45) > 5);
  for (const s of skin.shades) if (s.id !== "core") assert.ok(Math.abs(more(s.at)) <= 1, s.id);
  assert.equal(tuning.withChange(skin, undefined, "nowhere", "value", 1), skin, "no such shade");
});
test("past the last shade the colour stays, tuned or not", () => {
  const skin = material("skin"), was = of(skin);
  assert.deepEqual(at(was, 0.94), at(was, 1));
  const high = of(tuning.withChange(skin, undefined, "highlight", "temperature", -1));
  assert.deepEqual(at(high, 0.94), at(high, 1));
  assert.notDeepEqual(at(high, 1), at(was, 1));
});
test("Value is along the strip: more is lighter and less is darker, on every palette, shade and colour; untouched is unchanged", () => {
  const colours = ["#f4d8c8", "#8a5a3c", "#45271b", "#242026", "#9e4324", "#3c8c5c", "#35507f", "#e8e4dc"];
  for (const m of ramp.DEFAULT_MATERIALS) for (const [i, { id, at: v }] of m.shades.entries()) for (const c of colours) {
    const go = (to) => sum(at(of(tuning.withChange(m, undefined, id, "value", to), c), v)), name = `${m.id} ${id} ${c}`;
    const all = [-1, -0.5, -0.1, 0, 0.1, 0.5, 1].map(go);
    assert.ok(all.every((x, n) => !n || x >= all[n - 1]), `${name}: ${all}`);
    assert.equal(go(0), sum(at(of(m, c), v)), `${name} untouched`);
    // Where the strip has another colour beside it, it does change.
    const own = (n) => sum(at(of(m, c), m.shades[n].at)), below = i ? own(i - 1) : 0, above = i < m.shades.length - 1 ? own(i + 1) : 765;
    if (below < own(i) - 12) assert.ok(go(-1) < go(0), `${name} darker`);
    if (above > own(i) + 12) assert.ok(go(1) > go(0), `${name} lighter`);
  }
  assert.deepEqual(of(tuning.withChange(tuning.withChange(material("skin"), undefined, "core", "value", 0.1), undefined, "core", "value", 0)), of(material("skin")));
});
test("the first shade goes all the way to black and the last to white; the others stop before the shade beside them", () => {
  for (const m of ramp.DEFAULT_MATERIALS) {
    const first = m.shades[0], last = m.shades.at(-1);
    assert.deepEqual(at(of(tuning.withChange(m, undefined, first.id, "value", -1)), first.at), [0, 0, 0], m.id);
    assert.deepEqual(at(of(tuning.withChange(m, undefined, last.id, "value", 1)), last.at), [255, 255, 255], m.id);
    for (const s of m.shades) for (const to of [-1, 1]) {
      const moved = tuning.withChange(m, undefined, s.id, "value", to), spots = ramp.spotsOf(moved);
      assert.ok(spots.every((x, i) => x >= 0 && x <= 1 && (!i || x > spots[i - 1] + 0.019)), `${m.id} ${s.id} ${to}: ${spots}`);
      const [min, max] = ramp.valueRoom(m, undefined, s.id), kept = tuning.changeOf(moved, undefined, s.id).value;
      assert.ok(kept >= min - 1e-9 && kept <= max + 1e-9 && min <= 0 && max >= 0, `${m.id} ${s.id} is kept within its room`);
    }
  }
  // A shade moved makes room for the next one, or takes it.
  const skin = material("skin"), room = (m) => ramp.valueRoom(m, undefined, "core")[1];
  assert.ok(room(tuning.withChange(skin, undefined, "shadow", "value", 0.1)) > room(skin));
  assert.ok(room(tuning.withChange(skin, undefined, "shadow", "value", -0.1)) < room(skin));
  // Whatever a kit has kept, by hand or for one colour on top of all, shades stay in order.
  const wild = { ...skin, tune: { all: Object.fromEntries(skin.shades.map((s, i) => [s.id, { value: i % 2 ? -1 : 1, saturation: 0, temperature: 0 }])), colours: { deep: { core: { value: 1, saturation: 0, temperature: 0 }, halftone: { value: -1, saturation: 0, temperature: 0 } } } } };
  for (const id of [undefined, "deep"]) { const spots = ramp.spotsOf(wild, id); assert.ok(spots.every((x, i) => x >= 0 && x <= 1 && (!i || x >= spots[i - 1])), `${id}: ${spots}`); }
  // One colour's own Value has what room is left on top of everyone's.
  const shared = tuning.withChange(skin, undefined, "core", "value", 0.1);
  assert.ok(Math.abs(ramp.valueRoom(shared, "deep", "core")[1] - (ramp.valueRoom(skin, undefined, "core")[1] - 0.1)) < 1e-9);
});
test("Saturation and Temperature do what they say, on every palette and shade", () => {
  for (const m of ramp.DEFAULT_MATERIALS) for (const { id, at: v } of m.shades) {
    // White, black and greys have nowhere to go some ways: a middle colour, and not the ends.
    if (v === 0 || v === 1 || m.id === "ink") continue;
    const go = (slider, to) => at(of(tuning.withChange(m, undefined, id, slider, to)), v), spread = (c) => Math.max(...c) - Math.min(...c), warm = (c) => c[0] - c[2];
    assert.ok(spread(go("saturation", -1)) <= 2, `${m.id} ${id} grey`);
    assert.ok(warm(go("temperature", 1)) > warm(go("temperature", -1)), `${m.id} ${id} temperature`);
  }
});
test("a warm shadow on dark skin is warm, not red", () => {
  const [r, g, b] = at(of(tuning.withChange(material("skin"), undefined, "core", "temperature", 1), "#45271b"), 0.55);
  assert.ok(g > r * 0.3 && g > b, `${r} ${g} ${b}`);
});
test("a shade with a fixed colour is tuned like any other", () => {
  const eyes = material("eyes");
  assert.deepEqual(at(of(eyes), 1), [255, 255, 255]);
  assert.deepEqual(at(of(tuning.withChange(eyes, undefined, "highlight", "value", -1)), 1), [255, 255, 255], "its neighbour's change is not its own");
  assert.ok(sum(at(of(tuning.withChange(eyes, undefined, "catchlight", "value", -1)), 1)) < 3 * 250);
});
test("one colour is tuned on top of all of them, and a later change to all still reaches it", () => {
  let m = tuning.withChange(material("skin"), "deep", "core", "value", 0.1);
  assert.deepEqual(of(m, "#f4d8c8", "pale"), of(material("skin"), "#f4d8c8"), "the others stay");
  const one = at(of(m, "#45271b", "deep"), 0.55);
  assert.ok(sum(one) > sum(at(of(material("skin"), "#45271b"), 0.55)));
  m = tuning.withChange(m, undefined, "core", "value", 0.05);
  assert.ok(sum(at(of(m, "#45271b", "deep"), 0.55)) > sum(one));
  assert.deepEqual(of(m, "#45271b", "deep"), of(tuning.withChange(material("skin"), undefined, "core", "value", 0.1 + 0.05), "#45271b"), "the two add up");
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
test("palettes are kept in the kit as they are, and nonsense in them isn't", () => {
  const doc = tune(tune(sample(), "skin", undefined, "core", "value", 0.25), "skin", "deep", "base", "temperature", -1);
  const skin = (d) => d.palettes.find((m) => m.id === "skin");
  assert.deepEqual(skin(again(doc)), skin(doc));
  assert.deepEqual(again(sample()).palettes, JSON.parse(JSON.stringify(ramp.DEFAULT_MATERIALS.filter((m) => !["own", "fabric", "leather", "metal", "accessories"].includes(m.id)))), "the sample kit has the palettes a kit starts with, but those it has no use for");
  const odd = again({ ...doc, palettes: doc.palettes.map((m) => (m.id === "skin" ? { ...m, tune: { all: { core: { value: 9, saturation: "x" }, nowhere: { value: 1 }, base: {} }, colours: { deep: 3 } } } : m)) });
  assert.deepEqual(skin(odd).tune, { all: { core: { value: 1, saturation: 0, temperature: 0 } } });
  // Shades without an id or a grey are left out, the same id counts once, a base that is no shade is put right, and nine is the most.
  const own = (shades, base = "b") => again({ ...doc, palettes: [...doc.palettes, { id: "mine", name: "Mine", opacity: 1, base, shades }] }).palettes.find((m) => m.id === "mine");
  const read = own([{ id: "b", at: 0.5, fixed: "#102030" }, { id: "a", at: 0, fixed: "#000000" }, { at: 0.2, fixed: "#111111" }, { id: "a", at: 0.9, fixed: "#ffffff" }, { id: "c", at: 1, fixed: "nope" }], "gone");
  assert.deepEqual(read.shades.map((s) => s.id), ["a", "b", "c"]);
  assert.ok(read.shades.some((s) => s.id === read.base));
  assert.equal(read.shades[2].light, 1, "a colour that can't be read: the picked colour as it is");
  assert.equal(own([{ id: "a", at: 0, fixed: "#000000" }]), undefined, "one shade is no palette");
  assert.equal(own(Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, at: i / 11, fixed: "#808080" })), "s0").shades.length, 9);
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
test("undoing a change to a palette leaves the other palettes as they are now", () => {
  const before = sample(), after = tune(before, "skin", undefined, "core", "value", 1), now = tune(after, "hair", undefined, "base", "value", 1);
  const back = lists.steppedBack(now, after, before);
  assert.equal(back.palettes.find((m) => m.id === "skin"), before.palettes.find((m) => m.id === "skin"));
  assert.equal(back.palettes.find((m) => m.id === "hair"), now.palettes.find((m) => m.id === "hair"));
});

/** A kit tuned for all and for one, on a material of every kind of source. */
const tuned = () => {
  let doc = sample();
  for (const [i, m] of doc.palettes.entries()) {
    const shade = m.shades[i % m.shades.length].id, one = lists.coloursFor(doc, m)[1]?.colour.id;
    doc = tune(doc, m.id, undefined, shade, "value", 0.6);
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
    const got = bake.coloured(doc, painting, kit.pictureKey(job.option, job.layer), m, job.shade, false).data;
    assert.deepEqual([...got], [...want], `${m.id} ${colour?.name}`);
    // The same colour as the picture for one character: Picrew, PSD and the flat picture.
    assert.deepEqual([...bake.coloured(doc, painting, kit.pictureKey(job.option, job.layer), m, bake.shadeNow(doc, layer, character), false).data], [...want]);
    seen++;
  }
  assert.ok(seen > 40);
});
test("the exports follow a palette's two settings as the app does", () => {
  const base = sample();
  const withPalette = (id, its) => ({ ...base, palettes: base.palettes.map((m) => (m.id === id ? { ...m, ...its } : m)) });
  const kits = {
    "eyes, a colour for each layer": withPalette("eyes", { each: true }),
    "brows with colours of their own": lists.withFeaturePalette({ ...base, palettes: [...base.palettes, material("fabric")] }, "brows", "fabric"),
    "whites with one look": withPalette("whites", { colours: undefined }),
    "blush, one colour for the whole character": withPalette("blush", { each: undefined }),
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

test("A shade dragged toward dark gets darker and toward light lighter, and stays on its grey: on every palette and colour", () => {
  for (const m of ramp.DEFAULT_MATERIALS) for (const c of m.colours ?? [undefined]) for (const [i, s] of m.shades.entries()) {
    const look = (x) => sum(at(of(x, c?.colour, c?.id), s.at)), place = ramp.spotsOf(m, c?.id)[i], name = `${m.id} ${c?.id} ${s.id}`;
    const dark = tuning.withShadeAt(m, c?.id, s.id, 0), light = tuning.withShadeAt(m, c?.id, s.id, 1);
    assert.ok(look(dark) <= look(m) && look(m) <= look(light) && look(dark) < look(light), name);
    for (const x of [dark, light]) assert.deepEqual([x.shades, x.colours], [m.shades, m.colours], `${name}: only tuned`);
    const near = tuning.withShadeAt(m, c?.id, s.id, place + 0.01);
    assert.ok(Math.abs(ramp.spotsOf(near, c?.id)[i] - place - 0.01) < 1e-6, `${name}: it is where it was dragged`);
  }
});

test("Every shade dragged to the dark end makes every painted grey darker or the same", () => {
  const m = material("lipstick"), c = m.colours[0];
  const all = m.shades.reduce((x, s) => tuning.withShadeAt(x, c.id, s.id, 0), m);
  for (let g = 0; g <= 1; g += 0.05) assert.ok(sum(at(of(all, c.colour, c.id), g)) <= sum(at(of(m, c.colour, c.id), g)), `grey ${g}`);
});

test("Linked colours move together, and stop when the one dragged is stopped", () => {
  const m = material("lipstick"), [a, b, other] = m.colours, value = (x, c) => tuning.changeOf(x, c.id, "core").value;
  let x = tuning.withShadeAt(m, a.id, "core", 0, [b.id]);
  assert.ok(value(x, a) < 0);
  assert.equal(value(x, a), value(x, b));
  assert.equal(value(x, other), 0);
  const once = value(x, b);
  x = tuning.withShadeAt(tuning.withShadeAt(x, a.id, "core", 0, [b.id]), a.id, "core", 0, [b.id]);
  assert.ok(Math.abs(value(x, b) - once) < 1e-9, "held against its neighbour, nothing more happens");
});

test("Reset shades puts a colour's shades back on the palette's greys, untuned, and leaves the others", () => {
  const m = material("lipstick"), [a, b] = m.colours, seeded = (shift) => ({ base: m.base, shades: m.shades.map((s) => ({ ...s, at: s.at * shift })) });
  const extra = { ...m.shades[1], id: "mine", at: 0.01 }, bent = seeded(0.1);
  bent.shades.splice(2, 0, extra);
  const was = tuning.withShadeAt({ ...m, colours: m.colours.map((c) => (c === a ? { ...c, ramp: bent } : c === b ? { ...c, ramp: seeded(0.5) } : c)) }, a.id, "base", 1);
  assert.ok(tuning.isReshaded(was, a.id));
  const now = tuning.reshaded(was, a.id), its = now.colours[0].ramp.shades;
  assert.ok(!tuning.isReshaded(now, a.id));
  assert.deepEqual(its.filter((s) => s.id !== "mine").map((s) => s.at), m.shades.map((s) => s.at));
  assert.ok(its.every((s, i) => !i || s.at > its[i - 1].at), "a shade of its own is between its neighbours");
  assert.deepEqual(now.colours[1], was.colours[1]);
});
