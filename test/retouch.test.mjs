import assert from "node:assert/strict";
import { test } from "node:test";
import { Retouch } from "../src/paint/retouch.ts";

const W = 64, H = 48;
/** A layer with every grey and every alpha somewhere in it. */
const layer = () => {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = (i * 37) % 256; px[i * 4 + 3] = i % 5 ? (i * 91) % 256 : 0; }
  return px;
};
const flat = (grey) => { const px = new Uint8ClampedArray(W * H * 4).fill(grey); for (let i = 3; i < px.length; i += 4) px[i] = 255; return px; };
const stroke = (px, kind, strength, stamps, soft = 0.5) => {
  const r = new Retouch(px, W, H, kind, strength);
  for (const [x, y, d] of stamps) { const box = r.stamp(x, y, d, soft); if (box) r.apply(box); }
  return px;
};
const at = (px, x, y) => px[(y * W + x) * 4];

test("alpha and see-through pixels never change; the three channels stay one grey", () => {
  for (const kind of ["dodge", "burn"]) {
    const was = layer(), px = stroke(layer(), kind, 1, [[20, 20, 30], [40, 25, 30]]);
    for (let i = 0; i < px.length; i += 4) {
      assert.equal(px[i + 3], was[i + 3]);
      if (!was[i + 3]) assert.equal(px[i], was[i]);
      assert.ok(px[i] === px[i + 1] && px[i] === px[i + 2]);
    }
  }
});
test("burn never lightens, dodge never darkens, and both do something", () => {
  for (const [kind, sign] of [["dodge", 1], ["burn", -1]]) {
    const was = layer(), px = stroke(layer(), kind, 0.3, [[30, 24, 40]]);
    let changed = 0;
    for (let i = 0; i < px.length; i += 4) { assert.ok((px[i] - was[i]) * sign >= 0); if (px[i] !== was[i]) changed++; }
    assert.ok(changed > 200);
  }
});
test("crossing your own stroke is one pass; a second stroke goes further", () => {
  const spot = [30, 24, 20], once = stroke(flat(219), "burn", 0.2, [spot]);
  assert.deepEqual(stroke(flat(219), "burn", 0.2, Array(50).fill(spot)), once);
  assert.equal(at(once, 30, 24), 175); // skin's base to about its shadow (0.7 of 255 is 179)
  assert.equal(at(stroke(once.slice(), "burn", 0.2, [spot]), 30, 24), 140);
});
test("nothing changes outside the brush", () => {
  const px = stroke(flat(100), "dodge", 1, [[30, 24, 20]]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x + 0.5 - 30, y + 0.5 - 24) > 10.5) assert.equal(at(px, x, y), 100);
});
test("mirrored stamps are symmetrical, on the middle line too", () => {
  const stamps = [[10.3, 20.2, 15], [30, 24, 15], [31.8, 28, 15]];
  const px = stroke(flat(180), "burn", 0.4, stamps.flatMap(([x, y, d]) => [[x, y, d], [W - x, y, d]]));
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) assert.equal(at(px, x, y), at(px, W - 1 - x, y));
});
test("the smallest brush always lands; one off the layer does nothing", () => {
  for (const [x, y] of [[10, 10], [10.5, 10.5], [10.25, 10.9]]) assert.notDeepEqual(stroke(flat(200), "burn", 1, [[x, y, 1]], 0), flat(200));
  assert.deepEqual(stroke(flat(200), "burn", 1, [[-50, 10, 20], [30, 500, 20]]), flat(200));
});
