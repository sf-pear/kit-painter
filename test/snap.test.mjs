import { usualKit } from "./usual-kit.mjs";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, snap, kit;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  snap = await server.ssrLoadModule("/src/paint/snap.ts");
  kit = await server.ssrLoadModule("/src/kit.ts");
});
after(() => server.close());

const W = 200, H = 100;
const picture = (solid) => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y)) data[(y * W + x) * 4 + 3] = 255;
  return { width: W, height: H, data };
};
/** An arched opening in the left half, from column `a` to `b`, `rise` high, its corners on row `y0`; and its mirror image. */
const eye = (a, b, y0, rise = 10) => {
  const inside = (x, y) => { const t = (2 * (x - a)) / (b - a) - 1; return Math.abs(t) <= 1 && y >= y0 - rise * (1 - t * t) && y <= y0 + 5; };
  return picture((x, y) => inside(x, y) || inside(W - 1 - x, y));
};
const carry = (drawn, worn) => snap.carryOf(snap.edgesOf(drawn), snap.edgesOf(worn), W);
const none = picture(() => false);
const alphaAt = (data, x, y) => data[(y * W + x) * 4 + 3];

test("on the eye shape it was drawn on, or where there is no opening, a picture is as painted", () => {
  assert.equal(carry(eye(30, 70, 50), eye(30, 70, 50)), undefined);
  assert.equal(carry(none, eye(30, 70, 50)), undefined);
  assert.equal(carry(eye(30, 70, 50), none), undefined);
});
test("an opening somewhere else moves the picture just as far", () => {
  const c = carry(eye(30, 70, 50), eye(36, 76, 57));
  for (let x = 0; x < 100; x++) { assert.equal(c.across[x], -6); assert.equal(c.down[x], 7); }
  for (let x = 100; x < W; x++) { assert.equal(c.across[x], 6); assert.equal(c.down[x], 7); }
  const lash = snap.carried(picture((x, y) => x === 50 && y > 30 && y < 41), c);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) assert.equal(alphaAt(lash, x, y), x === 56 && y > 37 && y < 48 ? 255 : 0);
});
test("a wider opening spreads the columns evenly from corner to corner", () => {
  const { across } = carry(eye(40, 60, 50), eye(30, 70, 50));
  for (let x = 30; x <= 70; x++) assert.ok(Math.abs(x + across[x] - (40 + (x - 30) / 2)) < 1e-4);
});
test("the root line lands on the worn opening's top edge", () => {
  const drawn = eye(40, 60, 50, 6), worn = eye(28, 72, 55, 14), c = carry(drawn, worn);
  const [from] = snap.edgesOf(drawn), [to] = snap.edgesOf(worn);
  for (let x = to.from; x <= to.to; x++) {
    const s = x + c.across[x] - from.from, i = Math.floor(s), root = from.top[i] + ((from.top[i + 1] ?? from.top[i]) - from.top[i]) * (s - i);
    assert.ok(Math.abs(root + c.down[x] - to.top[x - to.from]) < 1e-3);
  }
});
test("wings outside the corners keep their shape and move with the nearest corner", () => {
  const c = carry(eye(40, 60, 50, 6), eye(30, 72, 58, 14));
  for (let x = 0; x < 30; x++) { assert.equal(c.across[x], 10); assert.equal(c.down[x], c.down[30]); }
  for (let x = 73; x < 100; x++) { assert.equal(c.across[x], -12); assert.equal(c.down[x], c.down[72]); }
});
test("a lash stays where it is whatever else is drawn", () => {
  const c = carry(eye(40, 60, 50), eye(30, 70, 55, 14)), one = (x, y) => x === 50 && y > 30 && y < 41;
  const alone = snap.carried(picture(one), c), more = snap.carried(picture((x, y) => one(x, y) || (x < 45 && y > 20) || (x === 58 && y > 60)), c);
  for (let y = 0; y < H; y++) for (let x = 45; x < 54; x++) assert.equal(alphaAt(more, x, y), alphaAt(alone, x, y));
});
test("one half without an opening stays as painted, and nothing crosses the middle", () => {
  const left = (p) => ({ ...p, data: p.data.map((v, i) => ((i >> 2) % W < 100 ? v : 0)) });
  const c = carry(eye(30, 70, 50), left(eye(40, 80, 50)));
  assert.ok(c.across.subarray(100).every((v) => v === 0) && c.down.subarray(100).every((v) => v === 0));
  const out = snap.carried(picture((x) => x >= 90 && x < 100), c);
  for (let x = 100; x < W; x++) assert.equal(alphaAt(out, x, 50), 0);
});

test("lashes say which eye shape they were drawn on; without that, the first", () => {
  let doc = usualKit(kit, 768, 768, ["Eyelids", "Eyelashes", "Eye makeup"]);
  const part = (d, name) => d.parts.find((p) => p.name === name), lids = part(doc, "Eyelids"), first = lids.options[0].id, cutout = lids.layers.find((l) => l.mask).id;
  doc = { ...doc, parts: doc.parts.map((p) => (p === lids ? { ...p, options: [...p.options, { id: "sleepy", name: "Sleepy" }] } : p)) };
  const lash = part(doc, "Eyelashes").options[0], layer = part(doc, "Eyelashes").layers[0];
  const shown = (d, shape) => kit.stackOf(d, kit.withPick(d.character, lids.id, shape), "#c89068").find((x) => x.id === kit.pictureKey(lash, layer)).snap;
  assert.equal(shown(doc, first), undefined);
  assert.deepEqual(shown(doc, "sleepy"), { drawn: `${first}:${cutout}`, worn: `sleepy:${cutout}` });

  const again = (d) => kit.readDoc(JSON.parse(JSON.stringify(d))), on = again(kit.withDrawnOn(doc, lash.id, "sleepy"));
  assert.equal(part(on, "Eyelashes").options[0].drawnOn, "sleepy");
  assert.equal(shown(on, "sleepy"), undefined);
  assert.deepEqual(shown(on, first), { drawn: `sleepy:${cutout}`, worn: `${first}:${cutout}` });
  assert.ok(!("drawnOn" in part(again(kit.withDrawnOn(doc, lash.id, "gone")), "Eyelashes").options[0]));

  const makeup = kit.stackOf(doc, kit.withPick(doc.character, lids.id, "sleepy"), "#c89068").find((x) => x.exclude);
  assert.deepEqual([makeup.exclude, makeup.snap], [`sleepy:${cutout}`, undefined]);
  assert.deepEqual([part(doc, "Eyelashes").group, part(doc, "Eye makeup").group], ["Eyes", "Eyes"]);
});

test("a pen on carried lashes paints under its own tip", () => {
  const c = carry(eye(30, 70, 50), eye(24, 80, 40));
  // One dot painted where the pen would be sent is shown where the pen was.
  for (const [x, y] of [[40, 36], [52, 38], [66, 35]]) {
    const [sx, sy] = snap.carriedFrom(c, x, y).map(Math.round);
    const out = snap.carried(picture((px, py) => Math.abs(px - sx) < 2 && Math.abs(py - sy) < 2), c);
    assert.ok(alphaAt(out, x, y) > 0, `${x},${y}`);
  }
});

test("a new lash option follows the eyes like the ones before it", () => {
  const doc = usualKit(kit, 768, 768, ["Eyelids", "Eyelashes"]), p = doc.parts.find((x) => x.name === "Eyelashes");
  const next = kit.withBlankOption(doc, p.id, { id: "new", name: "New" });
  assert.equal(next.parts.find((x) => x.id === p.id).layers.at(-1).snap, p.layers[0].snap);
});
