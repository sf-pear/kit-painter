import assert from "node:assert/strict";
import { test } from "node:test";
import { Push } from "../src/paint/push.ts";

const W = 96, H = 80;
const layer = (f) => {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [g, a] = f(x, y), i = (y * W + x) * 4; px[i] = px[i + 1] = px[i + 2] = g; px[i + 3] = a; }
  return px;
};
/** Stripes two pixels wide: the first thing to blur. */
const stripes = () => layer((x) => [x % 4 < 2 ? 40 : 220, 255]);
const disc = (cx, cy, r, grey = 200) => layer((x, y) => (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r ? [grey, 255] : [0, 0]));
const push = (px, drags) => {
  const p = new Push(px, W, H);
  for (const d of drags) for (const box of p.drag(...d)) p.apply(box);
  return px;
};
const middle = (px) => { let sx = 0, sy = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = px[(y * W + x) * 4 + 3]; sx += (x + 0.5) * a; sy += (y + 0.5) * a; n += a; } return [sx / n, sy / n]; };
const contrast = (px, y) => { let s = 0; for (let x = 40; x < 55; x++) s += Math.abs(px[(y * W + x) * 4] - px[(y * W + x + 1) * 4]); return s; };

test("a push of no distance changes nothing", () => {
  assert.deepEqual(push(stripes(), [[40, 40, 40, 40, 30, 0.5, 1]]), stripes());
});
test("the paint follows the brush, as far as the strength says", () => {
  const [x, y] = middle(push(disc(40, 40, 6), [[40, 40, 60, 30, 50, 0, 1]]));
  assert.ok(Math.abs(x - 60) < 2 && Math.abs(y - 30) < 2, `${x},${y}`);
  const half = middle(push(disc(40, 40, 6), [[40, 40, 60, 40, 60, 0, 0.5]]))[0];
  assert.ok(half > 45 && half < 56, `${half}`);
});
test("pixels the brush never reached stay identical", () => {
  const was = stripes(), px = push(stripes(), [[40, 40, 50, 40, 20, 1, 1]]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 29 || x > 61 || y < 29 || y > 51) for (let n = 0; n < 4; n++) assert.equal(px[(y * W + x) * 4 + n], was[(y * W + x) * 4 + n]);
});
test("mirrored pushes are symmetrical, across the middle line too", () => {
  const even = () => layer((x, y) => [Math.round((Math.min(x, W - 1 - x) * 7 + y * 3) % 256), Math.hypot(x + 0.5 - 48, y + 0.5 - 40) < 34 ? 255 : 0]);
  const px = push(even(), [[30, 45, 24, 35, 24, 0.5, 1, 48], [44, 30, 52, 40, 24, 0.5, 1, 48]]);
  assert.notDeepEqual(px, even());
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) for (const n of [0, 3]) assert.ok(Math.abs(px[(y * W + x) * 4 + n] - px[(y * W + W - 1 - x) * 4 + n]) <= 1, `${x},${y}`);
});
test("fifty small pushes stay far sharper than redrawing fifty times", () => {
  const drags = Array.from({ length: 50 }, (_, i) => [40 + i * 0.13, 40, 40 + (i + 1) * 0.13, 40, 60, 0, 1]);
  const kept = push(stripes(), drags), again = stripes();
  for (const d of drags) push(again, [d]);
  const was = contrast(stripes(), 40), a = contrast(kept, 40), b = contrast(again, 40);
  assert.ok(a > 0.7 * was, `kept ${a} of ${was}`);
  assert.ok(a > 1.5 * b, `kept ${a}, redrawn ${b}`);
});
test("there and back again comes out close to the start", () => {
  const was = disc(48, 40, 20), px = push(disc(48, 40, 20), [[60, 40, 68, 40, 30, 0.5, 1], [68, 40, 60, 40, 30, 0.5, 1]]);
  let off = 0;
  for (let i = 3; i < px.length; i += 4) off += Math.abs(px[i] - was[i]) / 255;
  assert.ok(off < 60, `${off} of about 1257 pixels`);
});
test("edges never go dark, and the canvas's edge holds", () => {
  const px = push(disc(40, 40, 15, 200), [[50, 40, 62, 33, 30, 0.3, 1]]);
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) assert.equal(px[i], 200);
  const full = push(layer(() => [150, 255]), [[48, H - 4, 48, H - 30, 40, 0.5, 1], [2, 40, 30, 40, 40, 0.5, 1]]);
  for (let i = 3; i < full.length; i += 4) assert.equal(full[i], 255);
});
test("hurrying takes longer steps, and still never tears", () => {
  const wide = push(layer((x) => [x * 2, 255]), []), fast = new Push(wide, W, H);
  for (const box of fast.drag(30, 40, 66, 40, 40, 0.2, 1, undefined, true)) fast.apply(box);
  // A picture that only gets lighter to the right still does: nothing was folded over.
  for (let x = 1; x < W; x++) assert.ok(wide[(40 * W + x) * 4] >= wide[(40 * W + x - 1) * 4] - 2, `at ${x}`);
});
