/** Opening brushes from files: what is read, how it is grouped, and what can't be read. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { createServer } from "vite";
import { MyPaint, testing, widthPainted } from "../src/paint/mypaint.ts";
import { Stamps } from "../src/paint/stamps.ts";
import { pngOf } from "./png.mjs";

const code = new WebAssembly.Module(readFileSync(new URL("../src/brushes/engine.wasm", import.meta.url)));
const engine = () => new MyPaint(new WebAssembly.Instance(code).exports);
const paints = testing(engine);
const tries = { myb: paints, stamp: (brush, pics) => { const s = new Stamps(); s.use(brush, pics); return widthPainted(s, "", 1) || undefined; } };
const builtIn = (name) => readFileSync(new URL(`../src/brushes/${name}.myb`, import.meta.url), "utf8");
const myb = (settings, more = {}) => JSON.stringify({ version: 3, settings: { radius_logarithmic: { base_value: 2, inputs: {} }, ...settings }, ...more });
const file = (name, text) => ({ name, bytes: typeof text === "string" ? strToU8(text) : text });
const zip = (files) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
const settings = (text) => JSON.parse(text).settings;
const W = 120, H = 80;
/** All the paint a level stroke leaves on an empty layer, or on `layer`. */
function paint(text, layer = new Uint8ClampedArray(W * H * 4)) {
  const e = engine();
  e.begin(layer, W, H, text, { size: 20, strength: 1, shade: 90 }, { x: 25, y: 40, pressure: 0.8, time: 0 });
  for (let i = 1; i <= 20; i++) e.move({ x: 25 + i * 3.5, y: 40, pressure: 0.8, time: i * 12 });
  e.end(); e.changed();
  return new Uint8ClampedArray(e.pixels());
}
const alpha = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return n; };

let server, sets, sizes, readBrush, readFiles, nameOf;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  ({ readBrush, readFiles, nameOf } = await server.ssrLoadModule("/src/brushes/reading.ts"));
  [sets, sizes] = await Promise.all(["sets", "settings"].map((x) => server.ssrLoadModule(`/src/brushes/${x}.ts`)));
});
after(() => server.close());

for (const name of ["ink", "solid", "soft-paint", "airbrush", "pencil", "charcoal", "chalk"]) test(`${name}: read from its file it paints as the app's own`, () => {
  const a = paint(builtIn(name)), b = paint(readBrush(builtIn(name)));
  assert.ok(alpha(b) > 0);
  assert.deepEqual(b, a);
});
test("a setting the file leaves out is what MyPaint takes for it", () => {
  const s = settings(readBrush('{"version":3,"settings":{"radius_logarithmic":{"base_value":1}}}'));
  assert.equal(s.hardness.base_value, 0.8);
  assert.deepEqual(s.opaque_multiply.inputs.pressure, [[0, 0], [1, 1]]);
});
test("version 2: lines with points in brackets", () => {
  const s = settings(readBrush("# mypaint brush file\nversion 2\nopaque 0.5 | pressure (0.0 0.0), (1.0 0.4)\nradius_logarithmic 1.5\ncolor_value 0.4\nstroke_treshold 0.1\nparent_brush_name a%20b\nnonsense\nhardness x\n"));
  assert.deepEqual(s.opaque, { base_value: 0.5, inputs: { pressure: [[0, 0], [1, 0.4]] } });
  assert.equal(s.change_color_v.base_value, 0.2);
  assert.equal(s.stroke_threshold.base_value, 0.1);
  assert.equal(s.hardness.base_value, 0.8);
  assert.equal(s.anti_aliasing.base_value, 0);
});
test("version 1: bare points, up to an x of 0", () => {
  const text = readBrush("# mypaint brush file\nradius_logarithmic 1.5 | speed 0.5 0.2 1.0 0.6 0.0 0.0 0.0 0.0\ncolor 0 0 0\nspeed 1.0\nopaque 1.0\n");
  assert.deepEqual(settings(text).radius_logarithmic.inputs.speed, [[0, 0], [0.5, 0.2], [1, 0.6]]);
  assert.ok(alpha(paint(text)) > 0);
});
test("settings the engine doesn't know, and changes of hue, don't break a brush", () => {
  const text = readBrush(myb({ softness: { base_value: 0.5, inputs: {} }, smudge_bucket: { base_value: 3, inputs: {} }, from_the_future: { base_value: 1, inputs: { mood: [[0, 0], [1, 1]] } }, colorize: { base_value: 1, inputs: {} }, change_color_hsv_s: { base_value: 0.5, inputs: {} } }));
  const d = paint(text);
  assert.ok(alpha(d) > 0);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) assert.ok(Math.abs(d[i] - 90) <= 4);
});
test("an eraser rubs out", () => {
  const full = new Uint8ClampedArray(W * H * 4).fill(255), text = readBrush(myb({ eraser: { base_value: 1, inputs: {} } }));
  assert.ok(alpha(paint(text, full)) < alpha(full));
  assert.equal(sizes.needsPaint(text), "under");
  assert.equal(sizes.needsPaint(readBrush(builtIn("ink"))), undefined);
});
test("numbers beyond reason are held back, so the app doesn't hang", () => {
  const text = readBrush(myb({ dabs_per_second: { base_value: 1e9, inputs: { pressure: [[0, 0], [1, 1e12]] } }, dabs_per_actual_radius: { base_value: 1e9 }, radius_logarithmic: { base_value: 900 } }));
  const start = performance.now();
  assert.notEqual(paints(text), undefined);
  assert.ok(performance.now() - start < 3000);
  assert.ok(Number.isFinite(sizes.madeWidth(text, 1)));
});
test("how wide a brush paints is measured: scattered by chance it is wider, and one that only smudges has a width too", () => {
  const plain = paints(readBrush(myb({}))), scattered = paints(readBrush(myb({ offset_by_random: { base_value: 0, inputs: { random: [[0, 0], [1, 3]] } } })));
  assert.ok(plain > 0.8 && plain < 1.4, `${plain}`);
  assert.ok(scattered > plain * 1.5, `${scattered}`);
  assert.ok(paints(readBrush(myb({ smudge: { base_value: 1 } }))) > 0.8);
});
test("a brush that crashes the engine is refused, and the next still paints", () => {
  let made = 0;
  const once = testing(() => { if (made++ === 0) return { begin() { throw new WebAssembly.RuntimeError("unreachable"); } }; return engine(); });
  assert.equal(once(readBrush(builtIn("ink"))), undefined);
  assert.ok(once(readBrush(builtIn("ink"))) > 0.5);
});

const BAD = {
  "empty.myb": "", "words.myb": "hello there", "cut.myb": builtIn("ink").slice(0, 900), "list.myb": "[1,2]", "null.myb": "null",
  "no-settings.myb": '{"version":3}', "old-json.myb": '{"version":2,"settings":{}}', "text.myb": myb({ opaque: { base_value: "1", inputs: {} } }),
  "points.myb": myb({ opaque: { base_value: 1, inputs: { pressure: [[0], ["a", 1]] } } }), "future.myb": "version 9\nopaque 1.0",
};
test("files that aren't brushes are named, and don't stop the others", () => {
  const { sets, failed } = readFiles([...Object.entries(BAD).map(([n, t]) => file(n, t)), file("photo.png", new Uint8Array([137, 80, 78, 71, 0, 255])), file("broken.zip", new Uint8Array([80, 75, 3, 4, 9, 9])), file("Good_one.myb", builtIn("ink"))], tries);
  assert.deepEqual(failed, [...Object.keys(BAD), "photo.png", "broken.zip"]);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.map((b) => b.name)]), [[undefined, ["Good one"]]]);
});
test("a set as MyPaint saves it: its groups, in its order", () => {
  const ink = builtIn("ink"), { sets, failed } = readFiles([file("set.zip", zip({ "me/b.myb": ink, "me/a_2.myb": ink, "me/a_2_prev.png": "x", "you/c#1.myb": ink, "extra.myb": ink, "order.conf": "# order\nGroup: Mine\nme/b\nme/a_2\nme/gone\nGroup: Yours\nyou/c#1\n" }))], tries);
  assert.deepEqual(failed, []);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.map((b) => b.name)]), [["Mine", ["b", "a 2"]], ["Yours", ["c"]], ["set", ["extra"]]]);
});
test("a zip with no list: by folder, else by the zip's name; a bad file in it is named", () => {
  const ink = builtIn("ink"), { sets, failed } = readFiles([file("My_set.zip", zip({ "one/a.myb": ink, "b.myb": ink, "one/bad.myb": "no", "__MACOSX/one/._a.myb": "no" }))], tries);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.map((b) => b.name)]), [["one", ["a"]], ["My set", ["b"]]]);
  assert.deepEqual(failed, ["bad.myb"]);
});
test("a zip with no brushes in it is named", () => {
  assert.deepEqual(readFiles([file("photos.zip", zip({ "a.png": "x" }))], tries), { sets: [], failed: ["photos.zip"] });
});
test("a Krita bundle that holds .myb files is a set named after it", () => {
  const { sets } = readFiles([file("Mine.bundle", zip({ "paintoppresets/a.myb": builtIn("ink"), "META-INF/manifest.xml": "x" }))], tries);
  assert.deepEqual(sets.map((s) => s.name), ["Mine"]);
});
test("names", () => assert.deepEqual(["classic/dry_brush#1.myb", "100%_Opaque.myb", "Set.zip"].map(nameOf), ["dry brush", "100% Opaque", "Set"]));

test("sets: opened again nothing doubles; renamed, and gone with the last brush", () => {
  const a = { name: "a", text: readBrush(builtIn("ink")), wide: 1 }, b = { name: "b", text: readBrush(builtIn("chalk")), wide: 4 };
  let now = sets.withSets([], [{ name: "S", brushes: [a] }, { brushes: [b] }], "My brushes");
  assert.deepEqual(now.map((s) => s.name), ["S", "My brushes"]);
  now = sets.withSets(now, [{ name: "S", brushes: [a, b] }], "My brushes");
  assert.deepEqual(now.map((s) => s.brushes.length), [2, 1]);
  assert.ok(now.flatMap((s) => s.brushes).every((x) => x.size >= 3 && x.size <= 300 && x.id.startsWith("own:")));
  const [first, second] = now[0].brushes;
  now = sets.withBrushNamed(now, first.id, "New");
  assert.equal(now[0].brushes[0].name, "New");
  now = sets.withoutBrush(sets.withoutBrush(now, first.id), second.id);
  assert.deepEqual(now.map((s) => s.name), ["My brushes"]);
});

const grey = (w, h, at) => { const rgba = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) rgba.set(at(i % w, Math.floor(i / w)), i * 4); return { w, h, rgba }; };
test("a picture opens as a brush that stamps it: dark paints, light and see-through don't, and its empty edge goes", () => {
  const dark = pngOf(grey(40, 30, (x, y) => (x >= 10 && x < 30 && y >= 5 && y < 15 ? [0, 0, 0, 255] : [255, 255, 255, 255])));
  const white = pngOf(grey(20, 20, (x) => (x < 8 ? [255, 255, 255, 255] : [0, 0, 0, 0])));
  const { sets: found, failed } = readFiles([file("My_leaf.png", dark), file("white.png", white), file("nothing.png", pngOf(grey(9, 9, () => [255, 255, 255, 255]))), file("cut.png", dark.slice(0, 60))], tries);
  assert.deepEqual(failed, ["nothing.png", "cut.png"]);
  const [leaf, pale] = found[0].brushes;
  assert.equal(leaf.name, "My leaf");
  assert.deepEqual([leaf.pics.tips[0].w, leaf.pics.tips[0].h, leaf.size], [20, 10, 20]);
  assert.ok(leaf.pics.tips[0].alpha.every((a) => a === 255));
  assert.deepEqual([pale.pics.tips[0].w, pale.pics.tips[0].h], [8, 20]);
});
test("a big picture is kept small enough to paint with", () => {
  const { sets: found } = readFiles([file("big.png", pngOf(grey(1500, 700, () => [0, 0, 0, 255])))], tries);
  assert.ok(Math.max(found[0].brushes[0].pics.tips[0].w, found[0].brushes[0].pics.tips[0].h) <= 512);
});
test("sets with pictures: each brush's are handed over once, and another picture is another brush", () => {
  const one = (n) => readFiles([file("a.png", pngOf(grey(12, 12, (x) => (x < n ? [0, 0, 0, 255] : [255, 255, 255, 255]))))], tries).sets;
  const kept = [], keep = (id) => kept.push(id);
  let now = sets.withSets([], one(6), "Mine", keep);
  now = sets.withSets(now, one(6), "Mine", keep);
  assert.equal(now[0].brushes.length, 1);
  now = sets.withSets(now, one(7), "Mine", keep);
  assert.deepEqual(kept, now[0].brushes.map((b) => b.id));
  assert.equal(kept.length, 2);
});
