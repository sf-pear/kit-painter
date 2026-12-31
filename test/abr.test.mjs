/** Photoshop's brush files: made here byte by byte, as real sets aren't ours to keep. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { zipSync } from "fflate";
import { createServer } from "vite";
import { testingStamps } from "../src/paint/mypaint.ts";
import { Stamps } from "../src/paint/stamps.ts";
import { joined } from "./png.mjs";

const be = (n, size) => { const b = new Uint8Array(size), v = new DataView(b.buffer); if (size === 2) v.setInt16(0, n); else if (size === 4) v.setInt32(0, n); else v.setFloat64(0, n); return b; };
const u16 = (n) => be(n, 2), u32 = (n) => be(n, 4), chars = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (s) => joined(u32(s.length + 1), ...[...s, "\0"].map((c) => u16(c.charCodeAt(0))));
const key = (s) => joined(u32(s.length === 4 ? 0 : s.length), chars(s));
const kind = (v) => {
  if (typeof v === "string") return joined(chars("TEXT"), text(v));
  if (typeof v === "boolean") return joined(chars("bool"), [v ? 1 : 0]);
  if (typeof v === "number") return joined(chars("UntF#Prc"), be(v, 8));
  if (Array.isArray(v)) return joined(chars("VlLs"), u32(v.length), ...v.map(kind));
  if (v.long !== undefined) return joined(chars("long"), u32(v.long));
  return joined(chars("Objc"), desc(v));
};
const desc = ({ is = "null", ...all }) => joined(text(""), key(is), u32(Object.keys(all).length), ...Object.entries(all).map(([k, v]) => joined(key(k), kind(v))));
const padded = (b) => joined(b, new Uint8Array(-b.length & 3));
const part = (name, body) => joined(chars("8BIM" + name), u32(body.length), padded(body));
const listed = (b) => joined(u32(b.length), padded(b));
const bits = (w, h, depth, packed, data) => joined(u32(0), u32(0), u32(h), u32(w), u16(depth), [packed], data);
const sample = (id, w, h, data, { depth = 8, packed = 0, minor = 2 } = {}) => listed(joined([id.length], chars(id), new Uint8Array(minor === 1 ? 10 : 264), bits(w, h, depth, packed, data)));
const pattern = (id, w, h, data) => { const one = joined(u32(8), u32(0), u32(0), u32(h), u32(w), u16(8), [0], data); return listed(joined(u32(1), u32(1), u16(h), u16(w), text("Paper"), [id.length], chars(id), u32(3), u32(0), u32(0), u32(0), u32(h), u32(w), u32(24), u32(1), u32(one.length), one)); };
const abr = (brushes, { samples = [], patterns = [], folders, version = 10, minor = 2 } = {}) => joined(u16(version), u16(minor), part("samp", joined(...samples)), part("patt", joined(...patterns)), part("desc", joined(u32(16), desc({ Brsh: brushes }))), ...(folders ? [part("phry", joined(u32(16), desc({ hierarchy: folders })))] : []));
const dyn = (by, jitter = 0, least = 0) => ({ is: "brVr", bVTy: { long: by }, fStp: { long: 25 }, jitter, "Mnm ": least });
const picture = (more = {}) => ({ is: "sampledBrush", Dmtr: 40, Angl: 30, Rndn: 50, "Nm  ": "x", Spcn: 20, Intr: true, flipX: true, flipY: false, sampledData: "tip-1", ...more });
const round = (more = {}) => ({ is: "computedBrush", Dmtr: 30, Hrdn: 100, Angl: 0, Rndn: 100, Spcn: 25, Intr: true, flipX: false, flipY: false, ...more });
const brush = (name, shape, more = {}) => ({ is: "brushPreset", "Nm  ": name, Brsh: shape, ...more });
const TIP = Uint8Array.of(255, 0, 128, 255, 0, 0), SAMPLE = sample("tip-1", 3, 2, TIP);

let server, readAbr, readFiles;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  ({ readAbr } = await server.ssrLoadModule("/src/brushes/abr.ts"));
  ({ readFiles } = await server.ssrLoadModule("/src/brushes/reading.ts"));
});
after(() => server.close());
const read = (bytes) => { const failed = []; return { all: [...readAbr(bytes, (n) => failed.push(n))], failed }; };
const tries = { myb: () => 1, stamp: testingStamps(new Stamps()) };

test("a picture tip: its picture, size, spacing, angle, roundness and flip", () => {
  const { all: [b] } = read(abr([brush("Leaf", picture())], { samples: [SAMPLE] }));
  assert.equal(b.name, "Leaf");
  assert.equal(b.size, 40);
  assert.deepEqual([...b.pics.tips[0].alpha], [...TIP]);
  assert.deepEqual(b.brush, { spacing: 0.2, angle: 30, ratio: 0.5, flow: 1, opacity: 1, flipX: true });
});
test("pictures packed as runs, in 16 bits, and in files of the other kind", () => {
  const packed = Uint8Array.of(0, 4, 0, 2, 2, 255, 0, 128, 254, 7), deep = joined(...[32768, 0, 16384, 32768, 0, 0].map(u16));
  assert.deepEqual([...read(abr([brush("a", picture())], { samples: [sample("tip-1", 3, 2, packed, { packed: 1 })] })).all[0].pics.tips[0].alpha], [255, 0, 128, 7, 7, 7]);
  assert.deepEqual([...read(abr([brush("a", picture())], { samples: [sample("tip-1", 3, 2, deep, { depth: 16, minor: 1 })], minor: 1, version: 6 })).all[0].pics.tips[0].alpha], [255, 0, 128, 255, 0, 0]);
});
test("a round tip is solid to its edge when hard, and fades when soft", () => {
  const at = (hard) => { const { w, alpha } = read(abr([brush("r", round({ Hrdn: hard }))])).all[0].pics.tips[0]; return alpha[(w / 2) * w + Math.round(w * 0.9)]; };
  assert.equal(at(100), 255);
  assert.ok(at(0) < 60 && at(0) > 0);
});
test("what answers to the pen, and to chance", () => {
  const { all: [b] } = read(abr([brush("d", round(), {
    useTipDynamics: true, minimumDiameter: 20, szVr: dyn(2, 30), angleDynamics: dyn(6, 10), roundnessDynamics: dyn(0), flipX: true, flipY: false,
    useScatter: true, scatterDynamics: dyn(2, 100), bothAxes: true, "Cnt ": { long: 3 },
    usePaintDynamics: true, prVr: dyn(0), opVr: dyn(2, 0, 10), toolOptions: { is: "PbTl", flow: { long: 40 }, Opct: { long: 80 } },
  })])), { brush: g } = b;
  assert.deepEqual(g.sizeBy, [{ by: "pressure", curve: [[0, 0.2], [1, 1]] }, { by: "random", curve: [[0, 0.7], [1, 1]] }]);
  assert.deepEqual(g.turn, [{ by: "path" }, { by: "random", much: 0.1 }]);
  assert.deepEqual([g.scatter, g.along, g.count, g.scatterBy], [0.5, true, 3, [{ by: "pressure" }]]);
  assert.deepEqual([g.flow, g.opacity, g.opacityBy, g.flowBy, g.flips], [0.4, 0.8, [{ by: "pressure", curve: [[0, 0.1], [1, 1]] }], undefined, { x: true, y: false }]);
});
test("the settings of a part that is turned off do nothing", () => {
  const { all: [b] } = read(abr([brush("d", round(), { useTipDynamics: false, szVr: dyn(2), useScatter: false, scatterDynamics: dyn(0, 100), usePaintDynamics: false, opVr: dyn(2) })]));
  assert.deepEqual(b.brush, { spacing: 0.25, angle: 0, ratio: 1, flow: 1, opacity: 1 });
});
test("paper: its picture, scale and depth; turned over it is the other way round", () => {
  const make = (InvT) => read(abr([brush("p", round(), { useTexture: true, Txtr: { is: "Ptrn", "Nm  ": "Paper", Idnt: "pat-1" }, textureScale: 50, textureDepth: 80, InvT })], { patterns: [pattern("pat-1", 2, 2, Uint8Array.of(0, 255, 255, 0))] })).all[0];
  assert.deepEqual(make(false).brush.paper, { across: 1, depth: 0.8 });
  assert.deepEqual([...make(false).pics.paper.alpha], [0, 255, 255, 0]);
  assert.deepEqual([...make(true).pics.paper.alpha], [255, 0, 0, 255]);
});
test("tips that are no picture, or whose picture is gone, are named and don't stop the rest", () => {
  const { all, failed } = read(abr([brush("Bristles", { is: "dBrush", Dmtr: 9 }), brush("Lost", picture({ sampledData: "gone" })), brush("$$$/Brushes/Soft=Soft", round())], { samples: [SAMPLE] }));
  assert.deepEqual(all.map((b) => b.name), ["Soft"]);
  assert.deepEqual(failed, ["Bristles", "Lost"]);
});
test("folders become sets", () => {
  const folders = [{ is: "Grup", "Nm  ": "Inks" }, { is: "preset" }, { is: "groupEnd" }, { is: "preset" }];
  const { sets, failed } = readFiles([{ name: "My_set.abr", bytes: abr([brush("a", round()), brush("b", round())], { folders }) }], tries);
  assert.deepEqual(failed, []);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.map((b) => b.name)]), [["Inks", ["a"]], ["My set", ["b"]]]);
});
test("files from before Photoshop 7", () => {
  const one = (kind, body) => joined(u16(kind), u32(body.length), body);
  const old = joined(u16(2), u16(3), one(1, joined(u32(0), u16(25), u16(12), u16(50), u16(45), u16(100))), one(2, joined(u32(0), u16(30), text("Star"), new Uint8Array(9), bits(3, 2, 8, 0, TIP))), one(7, u32(0)));
  const { all, failed } = read(old);
  assert.deepEqual(all.map((b) => [b.name, b.size, b.brush.spacing, b.brush.angle]), [["1", 12, 0.25, 45], ["Star", 3, 0.3, 0]]);
  assert.deepEqual(failed, ["3"]);
});
test("a zip of them, beside MyPaint's", () => {
  const ink = readFileSync(new URL("../src/brushes/ink.myb", import.meta.url)), bytes = zipSync({ "x/One.abr": abr([brush("a", round())]), "x/ink.myb": ink, "x/bad.abr": Uint8Array.of(0, 10, 0, 2, 1), "x/readme.txt": ink });
  const { sets, failed } = readFiles([{ name: "all.zip", bytes }], tries);
  assert.deepEqual(sets.map((s) => [s.name, s.brushes.length]), [["x", 1], ["One", 1]]);
  assert.deepEqual(failed, ["bad.abr"]);
});
test("faint brushes open too", () => assert.equal(readFiles([{ name: "f.abr", bytes: abr([brush("a", round(), { toolOptions: { is: "PbTl", flow: { long: 1 }, Opct: { long: 1 } } })]) }], tries).failed.length, 0));
test("cut anywhere, or with a wrong byte anywhere, it ends soon: brushes, or a file that is named", () => {
  const good = abr([brush("Leaf", picture(), { useScatter: true, scatterDynamics: dyn(0, 50) })], { samples: [SAMPLE], patterns: [pattern("p", 2, 2, Uint8Array.of(0, 255, 255, 0))], folders: [{ is: "preset" }] });
  const start = performance.now(), safe = (bytes) => { try { for (const b of readAbr(bytes, () => undefined)) assert.ok(b.pics.tips.length); } catch (e) { assert.ok(e instanceof Error && !(e instanceof assert.AssertionError), String(e)); } };
  for (let n = 0; n < good.length; n += 3) safe(good.slice(0, n));
  for (let n = 0; n < good.length; n++) for (const v of [0, 127, 255]) { const bad = good.slice(); bad[n] = v; safe(bad); }
  assert.ok(performance.now() - start < 8000, `${performance.now() - start} ms`);
});
