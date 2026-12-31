import assert from "node:assert/strict";
import { test } from "node:test";
import { SLACK, TAP_MS, Touches } from "../src/touches.ts";

const at = (id, x, y = 0, time = 0) => ({ id, x, y, time });
const two = (x = 100) => { const t = new Touches(); t.down(at(1, 0), true); t.down(at(2, x), false); return t; };

test("two fingers apart zoom in, and together zoom out by as much", () => {
  const t = two();
  t.move(at(2, 100 + SLACK));
  assert.ok(t.pinching);
  assert.equal(t.move(at(2, 216)).by, 2);
  assert.equal(t.move(at(2, 108)).by, 0.5);
});
test("a finger that barely moves is no pinch, and the view doesn't jump when it becomes one", () => {
  const t = two();
  assert.equal(t.move(at(2, 100 + SLACK - 1)), undefined);
  assert.ok(!t.pinching);
  assert.equal(t.move(at(2, 150)), undefined);
  assert.ok(t.pinching);
});
test("a quick tap with two or three fingers is told when the last one lifts", () => {
  const t = two();
  assert.equal(t.up(at(1, 0, 0, 90)), undefined);
  assert.equal(t.up(at(2, 0, 0, 100)), 2);
  t.down(at(1, 0), true); t.down(at(2, 50), false); t.down(at(3, 99), false);
  t.up(at(3, 0, 0, 80)); t.up(at(1, 0, 0, 90));
  assert.equal(t.up(at(2, 0, 0, 100)), 3);
});
test("one finger, a slow tap, a pinch and a finger the system took are no tap", () => {
  const one = new Touches();
  one.down(at(1, 0), true);
  assert.equal(one.up(at(1, 0, 0, 50)), undefined);
  const slow = two(); slow.up(at(1, 0, 0, 90));
  assert.equal(slow.up(at(2, 0, 0, TAP_MS + 1)), undefined);
  const pinch = two(); pinch.move(at(2, 200)); pinch.up(at(1, 0, 0, 90));
  assert.equal(pinch.up(at(2, 0, 0, 100)), undefined);
  const lost = two(); lost.up(at(1, 0, 0, 90), true);
  assert.equal(lost.up(at(2, 0, 0, 100)), undefined);
});
test("a finger whose lift was never heard of doesn't stay", () => {
  const t = two();
  t.down(at(3, 0), true);
  assert.equal(t.count, 1);
});
test("a third finger, or one lifting, leaves the view where it is", () => {
  const t = two();
  t.move(at(2, 150));
  t.down(at(3, 400), false);
  t.up(at(1, 0));
  assert.equal(t.move(at(2, 150)).by, 1);
});
