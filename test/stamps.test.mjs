/** The brush that stamps a picture, and reading the picture. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8 } from "fflate";
import { pngText, readPng } from "../src/brushes/png.ts";
import { Stamps } from "../src/paint/stamps.ts";
import { pngOf, rawPng } from "./png.mjs";

const W = 200, H = 100;
const pic = (w, h, at = () => 255) => ({ w, h, alpha: Uint8Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w))) });
const SQUARE = pic(20, 20), BAR = pic(40, 4), LEFT = pic(20, 20, (x) => (x < 10 ? 255 : 0));
const plain = { spacing: 0.1, angle: 0, flow: 1, opacity: 1 };
/** Chance that is the same each time. */
const seeded = (n = 7) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
function stroke(brush, tips, spots, { size = 20, layer = new Uint8ClampedArray(W * H * 4), ...more } = {}) {
  const e = new Stamps(seeded());
  e.use({ ...plain, ...brush }, Array.isArray(tips) ? { tips } : tips.tips ? tips : { tips: [tips] });
  const at = ([x, y, pressure = 1, extra = {}], i) => ({ x, y, pressure, time: i * 10, ...extra });
  e.begin(layer, W, H, "", { size, strength: 1, shade: 90, ...more }, at(spots[0], 0));
  spots.slice(1).forEach((s, i) => e.move(at(s, i + 1)));
  e.end(); e.changed();
  return new Uint8ClampedArray(e.pixels());
}
const a = (d, x, y) => d[(y * W + x) * 4 + 3];
/** What is painted: from x, from y, to x, to y. */
function box(d) {
  let b = [W, H, -1, -1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a(d, x, y) > 100) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
}
const near = (got, want, by = 1) => got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) <= by, `${got} for ${want}`));
const ACROSS = [[40, 50], [80, 50], [160, 50]];

test("a tap is one stamp, as big as asked, in the shade asked", () => {
  const d = stroke({}, SQUARE, [[100, 50]]);
  near(box(d), [90, 40, 109, 59], 0);
  assert.deepEqual([...d.slice((50 * W + 100) * 4, (50 * W + 100) * 4 + 4)], [90, 90, 90, 255]);
});
test("a stroke is even from end to end, and what it doesn't reach keeps its bytes", () => {
  const layer = new Uint8ClampedArray(W * H * 4).map((_, i) => (i * 7) % 251), d = stroke({}, SQUARE, ACROSS, { layer });
  for (let x = 45; x < 155; x++) assert.equal(a(d, x, 50), 255);
  for (let i = 0; i < d.length; i++) if (i < W * 38 * 4 || i > W * 62 * 4) assert.equal(d[i], layer[i]);
});
test("spacing leaves gaps, however the moves fall", () => {
  const holes = (spots) => { const d = stroke({ spacing: 2 }, SQUARE, spots); return Array.from({ length: 160 }, (_, x) => a(d, x + 30, 50) > 100 ? 1 : 0).join(""); };
  assert.equal(holes(ACROSS), holes([[40, 50], [47, 50], [91, 50], [93, 50], [160, 50]]));
  assert.ok(holes(ACROSS).includes("0000000000"));
});
test("angle: fixed, to the left, and following the stroke", () => {
  near(box(stroke({}, BAR, [[100, 50]], { size: 40 })), [80, 48, 119, 51]);
  near(box(stroke({ angle: 90 }, BAR, [[100, 50]], { size: 40 })), [98, 30, 101, 69]);
  // To the left: the painted left end of the bar goes down.
  const turned = box(stroke({ angle: 90 }, LEFT, [[100, 50]]));
  near(turned, [90, 50, 109, 59]);
  near(box(stroke({ turn: [{ by: "path" }] }, BAR, [[100, 20], [100, 80]], { size: 40 })), [98, 0, 101, 99]);
  near(box(stroke({ turn: [{ by: "path" }] }, BAR, [[40, 50], [160, 50]], { size: 40 })), [20, 48, 179, 51]);
});
test("a tap with a brush that follows the stroke still stamps", () => near(box(stroke({ turn: [{ by: "path" }] }, SQUARE, [[100, 50]])), [90, 40, 109, 59]));
test("the pen's lean turns it", () => near(box(stroke({ turn: [{ by: "lean" }] }, BAR, [[100, 50, 1, { tiltX: 0, tiltY: 0.6 }]], { size: 40 })), [98, 30, 101, 69]));
test("by chance: turned and scattered further than the plain one", () => {
  const plainBox = box(stroke({}, BAR, ACROSS, { size: 40 })), turned = box(stroke({ turn: [{ by: "random" }] }, BAR, ACROSS, { size: 40 })), wide = box(stroke({ scatter: 1 }, SQUARE, ACROSS));
  assert.ok(turned[3] - turned[1] > (plainBox[3] - plainBox[1]) * 4);
  assert.ok(wide[3] - wide[1] > 40);
});
test("opacity ends where it says, however often it crosses itself; flow builds up to it", () => {
  const back = [[40, 50], [160, 50], [40, 50], [160, 50]];
  assert.ok(Math.abs(a(stroke({ opacity: 0.5 }, SQUARE, back), 100, 50) - 128) <= 2);
  const once = a(stroke({ flow: 0.05 }, SQUARE, [[40, 50], [160, 50]]), 100, 50), thrice = a(stroke({ flow: 0.05 }, SQUARE, back), 100, 50);
  assert.ok(once > 40 && once < 200 && thrice > once + 30, `${once} ${thrice}`);
  assert.ok(a(stroke({ opacity: 0.2, builds: true }, SQUARE, back), 100, 50) > 200);
});
test("pressure: size, and how solid", () => {
  const curve = [[0, 0], [1, 1]];
  near(box(stroke({ sizeBy: [{ by: "pressure", curve }] }, SQUARE, [[100, 50, 0.5]])), [95, 45, 104, 54]);
  assert.ok(Math.abs(a(stroke({ opacityBy: [{ by: "pressure", curve }] }, SQUARE, [[40, 50, 0.4], [160, 50, 0.4]]), 100, 50) - 102) <= 2);
});
test("mirrored it is the same picture, turned over", () => {
  const d = stroke({ angle: 30, turn: [{ by: "random" }], scatter: 0.5 }, LEFT, [[30, 30], [70, 60]], { mirror: 100 });
  for (let y = 0; y < H; y++) for (let x = 0; x < 100; x++) assert.ok(Math.abs(a(d, x, y) - a(d, 199 - x, y)) <= 1, `${x} ${y}`);
  assert.ok(a(d, 50, 45) > 0);
});
test("over a see-through edge the shade is mixed by how much of each is there", () => {
  const layer = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < layer.length; i += 4) layer.set([200, 200, 200, 128], i);
  const d = stroke({ opacity: 0.5 }, SQUARE, [[100, 50]], { layer }), i = (50 * W + 100) * 4;
  assert.ok(Math.abs(d[i + 3] - 191) <= 2);
  assert.ok(Math.abs(d[i] - (90 * 0.5 + 200 * 0.25) / 0.75) <= 2);
});
test("paper shows through", () => {
  const paper = pic(4, 4, (x) => (x < 2 ? 255 : 0)), d = stroke({ paper: { across: 4, depth: 1 } }, { tips: [SQUARE], paper }, ACROSS);
  assert.equal(a(d, 100, 50), 255);
  assert.equal(a(d, 102, 50), 0);
});
test("several pictures take turns", () => {
  const d = stroke({ pick: "turns", spacing: 1 }, [SQUARE, LEFT], [[20, 50], [100, 50]]);
  assert.ok(a(d, 27, 50) > 200 && a(d, 47, 50) < 50);
});
test("off the canvas, or with no picture, nothing breaks", () => {
  stroke({ scatter: 3 }, SQUARE, [[-400, -400], [500, 500]], { size: 300 });
  assert.ok(stroke({}, [], ACROSS).every((v) => v === 0));
});
test("the biggest brush keeps up with the pen", () => {
  const S = 2048, e = new Stamps(seeded()), tip = pic(512, 512, (x, y) => (x * y) % 255);
  e.use({ ...plain, spacing: 0.05, turn: [{ by: "random" }] }, { tips: [tip] });
  e.begin(new Uint8ClampedArray(S * S * 4), S, S, "", { size: 300, strength: 1, shade: 90, mirror: 1024 }, { x: 200, y: 200, pressure: 1, time: 0 });
  const start = performance.now(), MOVES = 60;
  for (let i = 1; i <= MOVES; i++) { e.move({ x: 200 + i * 25, y: 200 + i * 20, pressure: 1, time: i * 16 }); e.changed(); }
  const each = (performance.now() - start) / MOVES;
  console.log(`# ${each.toFixed(1)} ms a move`);
  assert.ok(each < 40, `${each} ms a move`);
});

test("PNG: every kind of pixel, and rows kept as differences", () => {
  const px = (bytes, x = 0) => [...readPng(bytes).rgba.slice(x * 4, x * 4 + 4)];
  assert.deepEqual(px(pngOf({ w: 1, h: 1, rgba: Uint8Array.of(1, 2, 3, 4) })), [1, 2, 3, 4]);
  assert.deepEqual(px(rawPng(3, 1, 1, 0, [0, 0b01000000]), 1), [255, 255, 255, 255]);
  assert.deepEqual(px(rawPng(1, 1, 16, 0, [0, 100, 9])), [100, 100, 100, 255]);
  assert.deepEqual(px(rawPng(1, 1, 8, 4, [0, 50, 60])), [50, 50, 50, 60]);
  assert.deepEqual(px(rawPng(2, 1, 4, 3, [0, 0x01], [["PLTE", Uint8Array.of(9, 9, 9, 7, 8, 6)], ["tRNS", Uint8Array.of(0)]]), 1), [7, 8, 6, 255]);
  // Each row the same 10 20 30, by each filter.
  const { rgba } = readPng(rawPng(3, 5, 8, 0, [0, 10, 20, 30, 1, 10, 10, 10, 2, 0, 0, 0, 3, 5, 5, 5, 4, 0, 0, 0]));
  assert.deepEqual([...rgba].filter((_, i) => i % 4 === 0), Array(5).fill([10, 20, 30]).flat());
});
test("PNG: broken or endless ones are refused", () => {
  const good = pngOf({ w: 4, h: 4, rgba: new Uint8Array(64) });
  for (const bad of [new Uint8Array(), strToU8("hello"), good.slice(0, 50), rawPng(4, 4, 8, 6, [0, 1]), rawPng(60000, 60000, 8, 0, [0]), rawPng(1, 1, 8, 3, [0, 0]), rawPng(1, 1, 7, 0, [0, 0])]) assert.throws(() => readPng(bad));
});
test("PNG: the text in it", () => assert.equal(pngText(pngOf({ w: 1, h: 1, rgba: new Uint8Array(4) }, { preset: "<Preset/>", version: "2.2" })).get("preset"), "<Preset/>"));
test("paper that is taken away: a light press only reaches where it takes most, and a faint brush reaches as far as a strong one", () => {
  const tip = { w: 1, h: 1, alpha: Uint8Array.of(255) }, paper = { w: 2, h: 1, alpha: Uint8Array.of(255, 128) };
  const reached = (flow, pressure) => {
    const e = new Stamps();
    e.use({ spacing: 1, angle: 0, flow, opacity: 1, flowBy: [{ by: "pressure" }], paper: { across: 2, depth: 1, cuts: true } }, { tips: [tip], paper });
    e.begin(new Uint8ClampedArray(16 * 16 * 4), 16, 16, "", { size: 12, strength: 1, shade: 0 }, { x: 8, y: 8, pressure, time: 0 });
    e.changed();
    return [e.pixels()[(8 * 16 + 8) * 4 + 3] > 0, e.pixels()[(8 * 16 + 9) * 4 + 3] > 0];
  };
  assert.deepEqual(reached(1, 1), [true, true]);
  assert.deepEqual(reached(1, 0.3), [true, false]);
  assert.deepEqual(reached(0.1, 1), [true, true]);
});
