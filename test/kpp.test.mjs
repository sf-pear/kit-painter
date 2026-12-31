/** Krita's brush files: made here, as real sets aren't ours to keep. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { createServer } from "vite";
import { testingStamps } from "../src/paint/mypaint.ts";
import { Stamps } from "../src/paint/stamps.ts";
import { joined, pngOf } from "./png.mjs";

const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const base64 = (b) => Buffer.from(b).toString("base64");
const grey = (w, h, values) => pngOf({ w, h, rgba: Uint8Array.from(values.flatMap((v) => [v, v, v, 255])) });
const DOT = grey(2, 2, [0, 0, 0, 255]), ICON = { w: 1, h: 1, rgba: Uint8Array.of(200, 200, 200, 255) };
const sensor = (id, curve, more = "") => `<!DOCTYPE params>\n<params id="${id}" ${more}>${curve ? `<curve>${curve}</curve>` : ""}</params>`;
const ROUND = `<Brush type="auto_brush" spacing="0.1" angle="0" density="1" randomness="0"><MaskGenerator type="circle" id="default" diameter="20" ratio="1" hfade="1" vfade="1"/></Brush>`;
const picture = (file, more = "") => `<Brush type="png_brush" filename="${file}" spacing="0.2" angle="0" scale="10" ${more}/>`;
const OFF = { PressureSize: "false", PressureOpacity: "false", PressureFlow: "false" };
const preset = (tip, more = {}, { kind = "paintbrush", name = "My_brush", extra = "" } = {}) =>
  `<Preset paintopid="${kind}" name="${name}">${Object.entries({ ...OFF, brush_definition: tip, ...more }).map(([k, v]) => `<param name="${k}" type="string"><![CDATA[${v}]]></param>`).join("")}${extra}</Preset>`;
const kpp = (text) => pngOf(ICON, { version: "2.2", preset: text });
const gbr = (w, h, alpha) => joined(u32(29), u32(2), u32(w), u32(h), u32(1), strToU8("GIMP"), u32(10), [0], alpha);
const INK = readFileSync(new URL("../src/brushes/ink.myb", import.meta.url), "utf8");

let server, readKpp, presetIn, readFiles;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  ({ readKpp, presetIn } = await server.ssrLoadModule("/src/brushes/kpp.ts"));
  ({ readFiles } = await server.ssrLoadModule("/src/brushes/reading.ts"));
});
after(() => server.close());
const tries = { myb: () => 1, stamp: testingStamps(new Stamps()) };
const read = (text, files = {}) => readKpp(presetIn(kpp(text)), (name) => files[name]);
const open = (name, bytes) => readFiles([{ name, bytes }], tries);

test("a round tip: its name, size and spacing", () => {
  const b = read(preset(ROUND));
  assert.deepEqual([b.name, b.size], ["My_brush", 20]);
  assert.deepEqual(b.brush, { spacing: 0.1, angle: 0, flow: 1, opacity: 1 });
  const { w, h, alpha } = b.pics.tips[0];
  assert.equal(alpha[(h / 2) * w + w / 2], 255);
  assert.equal(alpha[0], 0);
});
test("a picture tip: dark paints, and it is as big as the file says", () => {
  const b = read(preset(picture("dot.png")), { "dot.png": DOT });
  assert.deepEqual([...b.pics.tips[0].alpha], [255, 255, 255, 0]);
  assert.equal(b.size, 20);
});
test("GIMP's tips, one and several", () => {
  const one = gbr(2, 1, [255, 9]), two = gbr(2, 1, [7, 255]);
  assert.deepEqual([...read(preset(picture("a.gbr").replace("png_", "gbr_")), { "a.gbr": one }).pics.tips[0].alpha], [255, 9]);
  const b = read(preset(picture("a.gih").replace("png_", "gbr_")), { "a.gih": joined(strToU8("Name\n2 ncells:2 sel0:incremental\n"), one, two) });
  assert.deepEqual(b.pics.tips.map((t) => [...t.alpha]), [[255, 9], [7, 255]]);
  assert.equal(b.brush.pick, "turns");
});
test("what answers to the pen, and to chance", () => {
  const { brush: b } = read(preset(ROUND, {
    PressureSize: "true", SizeSensor: sensor("pressure", "0,0.5;1,1;"), PressureOpacity: "true", OpacityValue: "0.8",
    OpacitySensor: `<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="declination"/></params>`,
    PressureRotation: "true", RotationSensor: sensor("drawingangle"), PressureScatter: "true", ScatterValue: "2", "Scattering/AxisX": "false", ScatterSensor: sensor("speed"),
    PressureMirror: "true", MirrorSensor: sensor("fuzzy"), HorizontalMirrorEnabled: "true", PaintOpAction: "1",
  }));
  assert.deepEqual(b.sizeBy, [{ by: "pressure", curve: [[0, 0.5], [1, 1]] }]);
  assert.equal(b.opacity, 0.8);
  assert.deepEqual(b.opacityBy, [{ by: "pressure" }, { by: "tilt", curve: [[0, 1], [1, 0]] }]);
  assert.deepEqual(b.turn, [{ by: "path" }]);
  assert.deepEqual([b.scatter, b.along, b.scatterBy], [2, undefined, [{ by: "speed" }]]);
  assert.deepEqual([b.flips, b.builds], [{ x: true, y: false }, true]);
});
test("paper: multiplied as it is, taken away the other way round", () => {
  const paper = base64(strToU8(base64(grey(2, 1, [0, 255])))), make = (mode) => read(preset(ROUND, { "Texture/Pattern/Enabled": "true", "Texture/Pattern/Pattern": paper, "Texture/Pattern/Scale": "3", "Texture/Pattern/TexturingMode": mode }));
  assert.deepEqual([make("0").brush.paper, [...make("0").pics.paper.alpha]], [{ across: 6, depth: 1 }, [0, 255]]);
  assert.deepEqual([make("1").brush.paper, [...make("1").pics.paper.alpha]], [{ across: 6, depth: 1, cuts: true }, [255, 0]]);
});
test("a tip kept in the brush itself", () => assert.equal(read(preset(picture("in.png"), {}, { extra: `<resources><resource type="brushes" filename="in.png"><![CDATA[${base64(DOT)}]]></resource></resources>` })).pics.tips.length, 1));
test("Krita's MyPaint brushes open as MyPaint's", () => {
  const { sets, failed } = open("a.kpp", kpp(preset("", { "MyPaint/json": base64(strToU8(INK)) }, { kind: "mypaintbrush", name: "Ink" })));
  assert.deepEqual(failed, []);
  assert.equal(sets[0].brushes[0].name, "Ink");
  assert.ok(JSON.parse(sets[0].brushes[0].text).settings.opaque);
  assert.equal(sets[0].brushes[0].pics, undefined);
});
test("other kinds, those that blend, and those without their tip aren't opened", () => {
  assert.throws(() => read(preset(ROUND, {}, { kind: "colorsmudge" })), /colorsmudge/);
  assert.throws(() => read(preset(ROUND, { CompositeOp: "erase" })), /erase/);
  assert.throws(() => read(preset(ROUND, { CompositeOp: "multiply" })), /multiply/);
  assert.throws(() => read(preset(ROUND, { EraserMode: "true" })), /erase/);
  assert.throws(() => read(preset(picture("gone.png"))), /missing/);
  assert.throws(() => read(preset(picture("a.svg").replace("png_", "svg_")), { "a.svg": DOT }), /not a tip/);
});
test("a bundle: tips from beside them, and those it can't open are named and don't stop the rest", () => {
  const bytes = zipSync({
    mimetype: strToU8("application/x-krita-resourcebundle"), "preview.png": DOT, "brushes/dot.png": DOT,
    "paintoppresets/b.kpp": kpp(preset(picture("dot.png"), {}, { name: "Dot" })), "paintoppresets/a.kpp": kpp(preset(ROUND, {}, { name: "Round" })),
    "paintoppresets/Wet_one.kpp": kpp(preset(ROUND, {}, { kind: "colorsmudge" })), "paintoppresets/bad.kpp": Uint8Array.of(1, 2, 3),
  });
  const { sets, failed } = open("My_set.bundle", bytes);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.map((b) => b.name)]), [["My set", ["Round", "Dot"]]]);
  assert.deepEqual(failed.sort(), ["Wet one", "bad"]);
});
test("a .kpp is a brush and not a picture to stamp with", () => {
  assert.deepEqual(open("Smudge.kpp", kpp(preset(ROUND, {}, { kind: "colorsmudge" }))), { sets: [], failed: ["Smudge"] });
  assert.equal(open("x.png", DOT).sets[0].brushes[0].name, "x");
});
test("text that unpacks to far more than it says is refused", () => {
  const start = performance.now(), { sets } = open("big.kpp", kpp(preset(ROUND, { x: "a".repeat(80_000_000) })));
  assert.ok(sets.length <= 1);
  assert.ok(performance.now() - start < 5000);
});
test("cut anywhere, or with a wrong character anywhere, it ends soon", () => {
  const good = preset(picture("a.gih").replace("png_", "gbr_"), { PressureSize: "true", SizeSensor: sensor("pressure", "0,0;1,1;") }), tip = joined(strToU8("N\n2 ncells:2\n"), gbr(2, 1, [255, 9]), gbr(2, 1, [7, 255])), start = performance.now();
  const safe = (text, file = tip) => { try { assert.ok(readKpp(text, () => file).pics.tips.length); } catch (e) { assert.ok(e instanceof Error && !(e instanceof assert.AssertionError), String(e)); } };
  for (let n = 0; n < good.length; n++) { safe(good.slice(0, n)); for (const c of "<>\"&9") safe(good.slice(0, n) + c + good.slice(n + 1)); }
  for (let n = 0; n < tip.length; n++) { safe(good, tip.slice(0, n)); for (const v of [0, 127, 255]) { const bad = tip.slice(); bad[n] = v; safe(good, bad); } }
  assert.ok(performance.now() - start < 8000, `${performance.now() - start} ms`);
});
