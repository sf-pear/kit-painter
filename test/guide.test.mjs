import assert from "node:assert/strict";
import { test } from "node:test";
import { JAW, headPath, jawAt, jawSpot, placeGuide, readGuide } from "../src/guide.ts";

test("the plain jaw is an oval, and its handle is on the outline", () => {
  const { out } = jawSpot(JAW);
  assert.ok(Math.abs(out - Math.SQRT1_2) < 0.001);
  assert.equal(placeGuide({ on: true, style: "stylised" }, 768, 768).jaw, JAW);
});
test("the jaw follows its handle, and stops at a point and at full", () => {
  for (const jaw of [0, 0.2, 0.5, 0.9, 1]) assert.ok(Math.abs(jawAt(jawSpot(jaw).out) - jaw) < 1e-9);
  assert.equal(jawAt(0), 0);
  assert.equal(jawAt(3), 1);
  assert.notEqual(headPath(0.2), headPath(0.8));
});
test("shoulders stay where they are put, in heads, and are kept with the kit", () => {
  const g = readGuide({ on: true, style: "stylised", top: 0.1, chin: 0.6, shoulders: 1.5, jaw: 0.7 });
  const p = placeGuide(g, 768, 768);
  assert.ok(Math.abs(p.shoulders - 0.85) < 1e-9);
  assert.equal(p.jaw, 0.7);
});
