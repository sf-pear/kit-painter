/** Selecting, moving, turning and bending pieces of a picture (`src/edit/`), and that it stands by itself. */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, test } from "node:test";
import { createServer } from "vite";

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
after(() => server.close());
const load = (f) => server.ssrLoadModule(`/src/${f}.ts`);
const mask = await load("edit/mask"), shape = await load("edit/shape"), snap = await load("edit/snapping"), piece = await load("edit/piece"), placing = await load("paint/placing");

const W = 96, H = 80;
const picture = (f) => { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [g, a] = f(x, y), i = (y * W + x) * 4; if (a) { data[i] = data[i + 1] = data[i + 2] = g; data[i + 3] = a; } } return { width: W, height: H, data }; };
const disc = (cx, cy, r, grey = 200) => (x, y) => [grey, Math.round(255 * Math.min(1, Math.max(0, r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5)))];
const both = (a, b) => (x, y) => (a(x, y)[1] ? a(x, y) : b(x, y));
const count = (m) => m.reduce((n, v) => n + (v >= 128), 0);
const middle = (d, on = () => true) => { let sx = 0, sy = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { const a = d[(y * W + x) * 4 + 3]; sx += (x + 0.5) * a; sy += (y + 0.5) * a; n += a; } return [sx / n, sy / n, n / 255]; };
const near = (a, b, by = 0.6) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= by), `${a} is not ${b}`);

test("src/edit knows nothing of kits, screens or React", () => {
  const dir = new URL("../src/edit/", import.meta.url);
  for (const f of readdirSync(dir)) {
    const text = readFileSync(new URL(f, dir), "utf8");
    for (const [, from] of text.matchAll(/from "([^"]+)"/g)) assert.match(from, /^\.\/\w+$/, `${f} imports ${from}`);
    assert.doesNotMatch(text, /\b(document|window|HTMLCanvasElement|ImageData)\b/, f);
  }
});

test("a rectangle takes whole pixels, whichever corner it starts from", () => {
  assert.equal(count(mask.boxMask([10, 10], [20, 15], W, H)), 50);
  assert.deepEqual(mask.boxMask([20, 15], [10, 10], W, H), mask.boxMask([10, 10], [20, 15], W, H));
  assert.equal(count(mask.boxMask([-50, -50], [500, 500], W, H)), W * H);
});
test("a lasso takes what is inside, with a soft edge, where it crosses itself too", () => {
  const ring = (r, turns = 1) => Array.from({ length: 60 * turns }, (_, i) => [48 + r * Math.cos((i * Math.PI) / 30), 40 + r * Math.sin((i * Math.PI) / 30)]);
  const m = mask.loopMask(ring(20), W, H);
  assert.ok(Math.abs(m.reduce((a, b) => a + b, 0) / 255 - Math.PI * 400) < 15);
  assert.ok(m.some((v) => v > 20 && v < 235));
  assert.deepEqual(count(mask.loopMask(ring(20, 2), W, H)), count(m));
  assert.equal(count(mask.loopMask([[1, 1], [5, 5]], W, H)), 0);
});
test("the wand takes one thing with its soft edge, and not the next", () => {
  const p = picture(both(disc(25, 40, 10), disc(70, 40, 10))), m = mask.wandMask(p.data, W, H, 25, 40, 32);
  assert.ok(p.data.every((v, i) => i % 4 !== 3 || !v || i / 4 % W > 48 || m[(i - 3) / 4]), "nothing of it is left behind");
  assert.equal(m[40 * W + 70], 0);
  // The empty part is a thing too, and takes no paint.
  const empty = mask.wandMask(p.data, W, H, 1, 1, 10);
  assert.equal(empty[40 * W + 25], 0);
  assert.ok(empty[2]);
});
test("tolerance says how unlike a shade may be", () => {
  const p = picture((x) => [x < 48 ? 100 : 130, 255]);
  assert.equal(count(mask.wandMask(p.data, W, H, 5, 5, 20)), 48 * H);
  assert.equal(count(mask.wandMask(p.data, W, H, 5, 5, 40)), W * H);
});
test("add, remove, turn round and mirror", () => {
  const a = mask.boxMask([0, 0], [10, 10], W, H), b = mask.boxMask([5, 0], [15, 10], W, H);
  assert.equal(count(mask.added(a, b)), 150);
  assert.equal(count(mask.removed(a, b)), 50);
  assert.equal(count(mask.inverted(a)), W * H - 100);
  assert.deepEqual(mask.boundsOf(mask.mirroredMask(a, W, W / 2), W), { x: W - 10, y: 0, w: 10, h: 10 });
});
test("the outline goes round each part once, as closed loops", () => {
  assert.equal(mask.outlineOf(mask.boxMask([2, 3], [6, 9], W, H), W, H), "M2 3L6 3L6 9L2 9Z");
  const frame = mask.removed(mask.boxMask([0, 0], [20, 20], W, H), mask.boxMask([5, 5], [10, 10], W, H));
  assert.equal(mask.outlineOf(frame, W, H).match(/M/g).length, 2);
  // Two that touch at a corner only.
  assert.equal(mask.outlineOf(mask.added(mask.boxMask([0, 0], [4, 4], W, H), mask.boxMask([4, 4], [8, 8], W, H)), W, H).match(/Z/g).length, 2);
  assert.equal(mask.outlineOf(new Uint8Array(W * H), W, H), "");
});

test("lifted and put back, the picture is exactly what it was", () => {
  const p = picture(disc(40, 40, 15)), it = piece.lift(p, mask.loopMask([[30, 20], [60, 30], [35, 60]], W, H));
  it.render();
  assert.deepEqual(it.out, p.data);
  it.shape = shape.moved(it.shape, 9, 4); it.render();
  assert.notDeepEqual(it.out, p.data);
  it.shape = shape.moved(it.shape, -9, -4); it.render();
  assert.deepEqual(it.out, p.data);
});
test("moved, every pixel stays as it was", () => {
  const p = picture(disc(40, 40, 9)), it = piece.lift(p);
  it.shape = shape.moved(it.shape, 20.3, -11.8);
  it.render();
  assert.deepEqual(it.out, picture(disc(60, 28, 9)).data);
});
test("moved a hundred times is as sharp as moved once, and leaves no trail", () => {
  const p = picture((x, y) => (x > 20 && x < 50 && y > 20 && y < 50 ? [x % 4 < 2 ? 40 : 220, 255] : [0, 0]));
  const many = piece.lift(p), once = piece.lift(p);
  for (let i = 0; i < 100; i++) { many.shape = shape.turned(shape.moved(many.shape, i % 2 ? 7 : -7, 3 - (i % 7)), i % 2 ? 0.3 : -0.3); many.render(i % 3 > 0); }
  many.shape = once.shape = shape.turned(shape.moved(once.shape, 10, 5), 0.2);
  many.render(); once.render();
  assert.deepEqual(many.out, once.out);
});
test("a corner scales in proportion and a side stretches; the far end stays", () => {
  const s = shape.shapeOf({ x: 20, y: 20, w: 20, h: 10 }), c = shape.resized(s, [1, 1], [60, 40]);
  near([c.sx, c.sy], [2, 2], 1e-9);
  near(shape.handleAt(c, [-1, -1]), [20, 20], 1e-9);
  const e = shape.resized(shape.turned(s, 0.7), [1, 0], [70, 60]), was = shape.handleAt(shape.turned(s, 0.7), [-1, 0]);
  assert.equal(e.sy, 1);
  near(shape.handleAt(e, [-1, 0]), was, 1e-9);
  // Dragged past the other end it stops, and never turns inside out.
  assert.ok(shape.resized(s, [1, 1], [-100, -100]).sx > 0);
});
test("twice as big has four times the paint, and a turn keeps it", () => {
  const p = picture(disc(40, 40, 8)), it = piece.lift(p), was = middle(p.data)[2];
  it.shape = { ...it.shape, sx: 2, sy: 2 }; it.render();
  assert.ok(Math.abs(middle(it.out)[2] / was - 4) < 0.1);
  it.shape = shape.turned(shape.shapeOf(it.cut.box), 1); it.render();
  assert.ok(Math.abs(middle(it.out)[2] / was - 1) < 0.02);
  it.shape = { ...shape.shapeOf(it.cut.box), sx: 0.3, sy: 0.3 }; it.render();
  assert.ok(Math.abs(middle(it.out)[2] / was - 0.09) < 0.02);
});
test("turned and scaled, an edge never goes dark or gets a halo", () => {
  const it = piece.lift(picture(disc(40, 40, 15, 180)));
  it.shape = shape.turned({ ...it.shape, sx: 1.3, sy: 0.8 }, 0.5); it.render();
  for (let i = 0; i < it.out.length; i += 4) if (it.out[i + 3]) assert.ok(Math.abs(it.out[i] - 180) <= 1, `${it.out[i]}`);
});
test("flipped twice is where it began; flipped across a line it is as far from it", () => {
  const p = picture(both(disc(20, 40, 8), disc(26, 34, 4))), it = piece.lift(p, undefined, { copy: true });
  assert.deepEqual(shape.flipped(shape.flipped(it.shape, "across"), "across"), it.shape);
  it.shape = shape.across(it.shape, W / 2); it.render();
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) assert.equal(it.out[(y * W + x) * 4 + 3], it.out[(y * W + W - 1 - x) * 4 + 3]);
});
test("a copy leaves what it was made from", () => {
  const p = picture(disc(20, 40, 8)), it = piece.lift(p, undefined, { copy: true });
  it.shape = shape.moved(it.shape, 40, 0); it.render();
  assert.ok(it.out[(40 * W + 20) * 4 + 3] === 255 && it.out[(40 * W + 60) * 4 + 3] === 255);
});
test("with a mirror line both sides move, away from each other", () => {
  const p = picture(both(disc(25, 40, 8), disc(W - 25, 40, 7))), it = piece.lift(p, mask.boxMask([10, 20], [40, 60], W, H), { mid: W / 2 });
  assert.equal(it.mid, W / 2);
  it.shape = shape.moved(it.shape, -5, 6); it.render();
  near(middle(it.out, (x) => x < 48), [20, 46, Math.PI * 64], 1.5);
  near(middle(it.out, (x) => x >= 48), [W - 20, 46, Math.PI * 49], 1.5);
  // Lifted again with another mask: nothing is remembered from the last.
  assert.equal(piece.lift(p, mask.boxMask([10, 20], [40, 60], W, H)).mid, undefined);
});
test("across the mirror line it is one thing", () => {
  assert.equal(piece.lift(picture(disc(48, 40, 10)), undefined, { mid: 48 }).mid, undefined);
  assert.equal(piece.lift(picture(disc(20, 40, 10)), undefined, { mid: 48 }).mid, undefined);
  assert.equal(piece.lift(picture(() => [0, 0])), undefined);
});

test("a flat mesh changes nothing, and what is held goes with the pointer", () => {
  const s = shape.turned(shape.shapeOf({ x: 20, y: 20, w: 40, h: 20 }), 0.4), flat = shape.flatMesh(s.box);
  for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 1], [-0.1, 1.1]]) near(shape.bentTo(flat, u, v), [20 + 40 * u, 20 + 20 * v], 1e-9);
  const corner = shape.bent(s, { point: 3 }, 5, -9), was = shape.putBy(s, [60, 20]);
  near(shape.putBy(corner, corner.mesh[3]), [was[0] + 5, was[1] - 9], 1e-9);
  // The other end isn't moved at all.
  near(shape.bentTo(corner.mesh, 0.1, 0.5), [24, 30], 1e-9);
  const held = shape.bent(s, { u: 0.4, v: 0.6 }, 3, 7), at = (x) => shape.putBy(x, shape.bentTo(shape.meshOf(x), 0.4, 0.6));
  near(at(held), [at(s)[0] + 3, at(s)[1] + 7], 1e-9);
  assert.ok(shape.nearestOn(held, at(held)).off < 0.1);
});
test("a bent piece has no holes, and one corner bent leaves the other end alone", () => {
  const p = picture((x, y) => (x >= 20 && x < 70 && y >= 30 && y < 50 ? [120, 255] : [0, 0])), it = piece.lift(p);
  it.shape = shape.bent(it.shape, { point: 3 }, 8, -14); it.render();
  for (let y = 33; y < 47; y++) for (let x = 23; x < 66; x++) assert.equal(it.out[(y * W + x) * 4 + 3], 255, `${x},${y}`);
  for (let y = 25; y < 55; y++) for (let x = 15; x < 34; x++) assert.ok(Math.abs(it.out[(y * W + x) * 4 + 3] - p.data[(y * W + x) * 4 + 3]) <= 1, `${x},${y}`);
  assert.ok(it.out[(22 * W + 74) * 4 + 3] > 0);
});

test("it catches on the bottom of the thing beside it, and on the mirrored place", () => {
  const lash = { x: 10, y: 30, w: 20, h: 8 }, other = { x: 63, y: 32.5, w: 20, h: 8 };
  const s = snap.snapped(other, [lash], 4, 48);
  near([other.x + s.dx, other.y + s.dy], [66, 30], 1e-9);
  assert.ok(s.lines.some((l) => l.y === 38 && l.from === 10 && l.to === 86));
  assert.deepEqual(snap.snapped(other, [lash], 1), { dx: 0, dy: 0, lines: [] });
  assert.equal(snap.snappedAngle(Math.PI / 2 + 0.03), Math.PI / 2);
  assert.equal(snap.snappedAngle(0.3), 0.3);
});
test("separate things are found apart, and specks aren't things", () => {
  const p = picture(both(both(disc(25, 40, 10), disc(70, 40, 6)), disc(50, 5, 1))), all = snap.thingsIn(p.data, W, H);
  assert.equal(all.length, 2);
  near([all[0].x, all[0].y, all[0].w, all[0].h], [15, 30, 20, 20], 1);
});

test("carried and widened, a place on the screen and in the picture lead to each other", () => {
  const acrossBy = new Float32Array(W), down = new Float32Array(W);
  for (let x = 0; x < W; x++) { const half = x < 48 ? 0 : 48, k = (x - half) / 47; acrossBy[x] = 4 * k * (1 - k) * 4 - 1; down[x] = 5 * Math.sin(k * 3); }
  const at = placing.placingOf(W, H, { across: acrossBy, down }, { by: 0.15, band: { start: 0.4, end: 0.8 } });
  for (const [x, y] of [[20, 30], [30.5, 50], [70, 60], [60.2, 20]]) near(at.from(...at.to(x, y)), [x, y], 0.1);
  assert.equal(placing.placingOf(W, H), undefined);
  const p = picture(disc(25, 40, 8)), it = piece.lift(p, undefined, { placing: at }), was = middle(p.data);
  it.render();
  assert.deepEqual(it.out, p.data);
  it.shape = shape.moved(it.shape, 3, 10); it.render();
  // On the screen it moved by just that.
  const now = middle(it.out), a = at.to(was[0], was[1]), b = at.to(now[0], now[1]);
  near([b[0] - a[0], b[1] - a[1]], [3, 10], 1);
});
test("painting stays inside what is picked, and its soft edge mixes the two", () => {
  const before = new Uint8ClampedArray([10, 10, 10, 255, 10, 10, 10, 255, 0, 0, 0, 0, 50, 50, 50, 255]), after = new Uint8ClampedArray([200, 200, 200, 255, 200, 200, 200, 255, 200, 200, 200, 200, 90, 90, 90, 255]);
  const out = piece.within(before, after, new Uint8Array([255, 0, 51, 51]));
  assert.deepEqual([...out], [200, 200, 200, 255, 10, 10, 10, 255, 200, 200, 200, 40, 58, 58, 58, 255]);
});
test("a copy is stamped where it is, and can be taken back", () => {
  const p = picture(disc(20, 40, 8)), it = piece.lift(p), first = it.now;
  it.stamp();
  it.shape = shape.across(it.shape, W / 2); it.render();
  assert.ok(it.out[(40 * W + 20) * 4 + 3] === 255 && it.out[(40 * W + W - 21) * 4 + 3] === 255);
  it.back(first); it.render();
  assert.deepEqual(it.out, p.data);
});
test("pasted on another picture, it lies over what is there, exactly", () => {
  const cut = piece.cuttingOf(picture(disc(30, 30, 8, 90))), on = picture(disc(60, 50, 8)), it = piece.pasted(on, cut);
  it.render();
  assert.equal(it.out[(30 * W + 30) * 4], 90);
  assert.equal(it.out[(50 * W + 60) * 4], 200);
  assert.equal(piece.cuttingOf(picture(() => [0, 0])), undefined);
});
