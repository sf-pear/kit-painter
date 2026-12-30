import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { engineSize, softOf, strokeWidth, withSoftness } from "../src/brushes/settings.ts";
import { MyPaint } from "../src/paint/mypaint.ts";

const { instance } = await WebAssembly.instantiate(readFileSync(new URL("../src/brushes/engine.wasm", import.meta.url)));
const W = 700, H = 400;
/** The height of a level stroke: every row with paint on it. */
function painted(text, size, pressure) {
  const e = new MyPaint(instance.exports);
  e.begin(new Uint8ClampedArray(W * H * 4), W, H, text, { size, strength: 1, shade: 60 }, { x: 200, y: 200, pressure, time: 0 });
  for (let i = 1; i <= 75; i++) e.move({ x: 200 + i * 4, y: 200, pressure, time: i * 8 });
  e.end();
  e.changed();
  const d = e.pixels();
  let top = H, bottom = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { top = Math.min(top, y); bottom = y; }
  return bottom < 0 ? 0 : bottom - top + 1;
}
/** Each file, how hard a mouse presses with it, and how far off its circle may be. Scattered dabs never end twice at the same place. */
const BRUSHES = [["ink", 1, 0.05], ["solid", 1, 0.05], ["soft-paint", 0.7, 0.05], ["airbrush", 0.7, 0.15], ["pencil", 0.7, 0.2], ["charcoal", 0.7, 0.2], ["chalk", 0.7, 0.2]];

for (const [name, mouse, off] of BRUSHES) {
  const text = readFileSync(new URL(`../src/brushes/${name}.myb`, import.meta.url), "utf8");
  test(`${name}: the circle is as wide as the stroke`, () => {
    for (const size of [6, 24, 60]) for (const pressure of [mouse, 1]) {
      const given = engineSize(text, size, mouse), circle = strokeWidth(text, given, pressure), stroke = painted(text, given, pressure);
      assert.ok(Math.abs(circle - stroke) <= Math.max(2, stroke * off), `size ${size}, pressure ${pressure}: circle ${circle}, stroke ${stroke}`);
    }
  });
  test(`${name}: the smallest sizes paint`, () => {
    for (const size of [1, 2, 3]) for (const soft of [softOf(text), 0.9]) assert.ok(painted(withSoftness(text, soft), engineSize(text, size, mouse), mouse) > 0, `size ${size}, soft ${soft}`);
  });
  test(`${name}: at its own softness it is the file as made`, () => {
    assert.equal(withSoftness(text, softOf(text)), text);
    assert.ok(painted(withSoftness(text, 1), engineSize(text, 24, mouse), mouse) > 0);
  });
}

test("airbrush: a stroke starts as faint as it goes on", () => {
  const text = readFileSync(new URL("../src/brushes/airbrush.myb", import.meta.url), "utf8"), e = new MyPaint(instance.exports);
  const spot = (x) => ({ x, y: 200, pressure: 0.7, time: x });
  e.begin(new Uint8ClampedArray(W * H * 4), W, H, text, { size: 60, strength: 1, shade: 60 }, spot(200));
  for (let x = 204; x <= 500; x += 4) e.move(spot(x));
  e.end();
  e.changed();
  const d = e.pixels(), alpha = (x) => d[(200 * W + x) * 4 + 3];
  let start = 0;
  for (let x = 160; x < 260; x++) start = Math.max(start, alpha(x));
  assert.ok(start <= alpha(350) * 1.2, `${start} at the start, ${alpha(350)} on the way`);
});
