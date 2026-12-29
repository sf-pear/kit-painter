import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MyPaint } from "../src/paint/mypaint.ts";

const { instance } = await WebAssembly.instantiate(readFileSync(new URL("../src/brushes/engine.wasm", import.meta.url)));
const text = (name) => readFileSync(new URL(`../src/brushes/${name}.myb`, import.meta.url), "utf8");
const W = 200, H = 130;
const settings = { size: 20, strength: 1, shade: 90 };
function line(engine, layer, name, s = settings, from = 30, to = 80) {
  engine.begin(layer, W, H, text(name), s, { x: from, y: 60, pressure: 0.7, time: 0 });
  for (let i = 1; i <= 20; i++) engine.move({ x: from + ((to - from) * i) / 20, y: 60, pressure: 0.7, time: i * 12 });
  engine.end();
  const box = engine.changed();
  return { box, out: new Uint8ClampedArray(engine.pixels()) };
}
const empty = () => new Uint8ClampedArray(W * H * 4);
const ink = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return n; };

for (const name of ["ink", "solid", "soft-paint", "airbrush", "pencil", "charcoal", "chalk"]) {
  test(`${name}: paints greys only, in the shade picked`, () => {
    const { out, box } = line(new MyPaint(instance.exports), empty(), name);
    assert.ok(box && ink(out) > 0);
    for (let i = 0; i < out.length; i += 4) {
      assert.equal(out[i], out[i + 1]);
      assert.equal(out[i], out[i + 2]);
      if (out[i + 3] > 40) assert.ok(Math.abs(out[i] - 90) <= 4, `${out[i]} at alpha ${out[i + 3]}`);
    }
  });
  test(`${name}: a tap leaves a mark`, () => {
    const e = new MyPaint(instance.exports);
    e.begin(empty(), W, H, text(name), settings, { x: 100, y: 60, pressure: 0.7, time: 0 });
    e.end();
    e.changed();
    assert.ok(ink(e.pixels()) > 0);
  });
}

test("what the brush doesn't reach keeps its exact bytes", () => {
  const layer = empty();
  for (let i = 0; i < layer.length; i += 4) { layer[i] = layer[i + 1] = layer[i + 2] = (i / 4) % 256; layer[i + 3] = (i >> 6) % 256; }
  const { out } = line(new MyPaint(instance.exports), layer, "ink");
  for (let y = 0; y < H; y++) {
    if (Math.abs(y - 60) < 25) continue;
    for (let i = y * W * 4; i < (y + 1) * W * 4; i++) assert.equal(out[i], layer[i]);
  }
});

test("mirror: both sides are the same", () => {
  const { out } = line(new MyPaint(instance.exports), empty(), "charcoal", { ...settings, size: 6, mirror: 100 });
  let left = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < 100; x++) {
    const a = out[(y * W + x) * 4 + 3], b = out[(y * W + (W - 1 - x)) * 4 + 3];
    left += a;
    assert.ok(Math.abs(a - b) <= 2, `${x},${y}: ${a} and ${b}`);
  }
  assert.ok(left > 0);
});

test("strength: less lays down less, and doesn't wear off from stroke to stroke", () => {
  const e = new MyPaint(instance.exports), weak = { ...settings, strength: 0.2 };
  const full = ink(line(e, empty(), "ink").out), first = ink(line(e, empty(), "ink", weak).out), third = (line(e, empty(), "ink", weak), ink(line(e, empty(), "ink", weak).out));
  assert.ok(first < full * 0.95);
  assert.ok(Math.abs(first - third) < first * 0.05);
});

test("a stroke that leaves the canvas is fine", () => {
  const { out } = line(new MyPaint(instance.exports), empty(), "soft-paint", settings, -60, 260);
  assert.ok(ink(out) > 0);
});
