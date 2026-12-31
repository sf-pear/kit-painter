import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";
import { usualKit } from "./usual-kit.mjs";

const W = 80, H = 60;
class Picture { constructor(a, b, c) { if (typeof a === "number") { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } else { this.data = a; this.width = b; this.height = c; } } }
/** As much of a canvas as `flat` uses. */
const canvas = () => {
  let on;
  const its = () => (on ??= new Picture(c.width, c.height)), c = {
    width: 0, height: 0, its,
    getContext: () => ({
      putImageData: (p) => { on = new Picture(p.data.slice(), p.width, p.height); },
      getImageData: () => new Picture(its().data.slice(), c.width, c.height),
      drawImage: (top) => over(its().data, top.its().data, 1, "normal"),
    }),
  };
  return c;
};
/** One picture laid on another by the sums a PSD is read with: a blend also paints where nothing is under it. */
function over(d, t, opacity, blend) {
  for (let i = 0; i < d.length; i += 4) {
    const a = (t[i + 3] / 255) * opacity, u = d[i + 3] / 255, all = a + u - a * u;
    if (!a) continue;
    for (let n = 0; n < 3; n++) { const mixed = blend === "multiply" ? (d[i + n] * t[i + n]) / 255 : t[i + n]; d[i + n] = ((1 - a) * u * d[i + n] + (1 - u) * a * t[i + n] + a * u * mixed) / all; }
    d[i + 3] = all * 255;
  }
}

let server, kit, bake, out, images;
before(async () => {
  globalThis.ImageData = Picture;
  globalThis.document = { createElement: canvas };
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  bake = await server.ssrLoadModule("/src/bake.ts");
  out = await server.ssrLoadModule("/src/export-psd.ts");
  images = await server.ssrLoadModule("/src/export-images.ts");
});
after(async () => { await server.close(); delete globalThis.ImageData; delete globalThis.document; });

const painted = (solid, grey = 128) => {
  const p = new Picture(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y)) p.data.set([grey, grey, grey, 255], (y * W + x) * 4);
  return p;
};
const box = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
const both = (x0, y0, x1, y1) => (x, y) => box(x0, y0, x1, y1)(x, y) || box(x0, y0, x1, y1)(W - 1 - x, y);
const layered = (pictures) => ({
  w: W, h: H, has: (k) => k in pictures,
  layer: (k) => ({
    snapshot: () => new Picture(pictures[k].data.slice(), W, H),
    bounds: () => { let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let i = 0; i < W * H; i++) if (pictures[k].data[i * 4 + 3] >= 8) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; },
  }),
});

/** A plain part with one layer. */
const part = (id, options, layer = {}, more = {}) => ({ id, name: id, options: options.map((o) => ({ id: o, name: o })), layers: [{ id: `${id}-l`, name: "Layer", palette: "", ...layer }], ...more });
/** A character with lashes drawn on one eye shape and worn on another, and everything else that moves, cuts or fades a layer. */
function made() {
  const eyes = part("eyes", ["low", "high"]);
  eyes.layers.unshift({ id: "opening", name: "Opening", palette: "", mask: true });
  const mouth = part("mouth", ["lips"]);
  mouth.layers.push({ id: "lipstick", name: "Lipstick", palette: "lipstick", fades: true });
  const parts = [
    part("body", ["base"], { warpsWithBuild: true }), part("ink", ["rose"], { keep: true, blendId: "tattoo", warpsWithBuild: true }), mouth,
    part("shadow", ["smoky"], { keep: true, blendId: "makeup", exclude: "opening" }), eyes, part("lashes", ["long", "short"], { snap: "opening" }), part("stray", ["hairs"], { optional: true }),
  ];
  const base = usualKit(kit, W, H, ["Body"]);
  const doc = {
    ...base, parts, stack: ["body-l", "ink-l", "mouth-l", "lipstick", "shadow-l", "eyes-l", "lashes-l", "stray-l"], buildBand: { start: 0.2, end: 0.6 },
    blends: [{ id: "tattoo", name: "Tattoo", blend: "skin-ink", opacity: 1 }, { id: "makeup", name: "Makeup", blend: "skin-makeup", opacity: 0.7 }],
    character: { picks: { eyes: "high", lashes: "long" }, colours: {}, fades: { lipstick: 0 }, off: ["stray-l"], build: 15 },
  };
  const painting = layered({
    "base:body-l": painted(box(15, 5, 65, 58), 180), "rose:ink-l": painted(box(5, 40, 40, 56), 90),
    "lips:mouth-l": painted(box(35, 42, 45, 46), 60), "lips:lipstick": painted(box(35, 42, 45, 46), 30),
    "smoky:shadow-l": painted(both(20, 10, 38, 32), 70),
    "low:opening": painted(both(24, 30, 36, 34)), "high:opening": painted(both(22, 16, 34, 20)),
    "low:eyes-l": painted(both(22, 34, 36, 36), 40), "high:eyes-l": painted(both(20, 20, 34, 22), 40),
    "long:lashes-l": painted(both(24, 26, 36, 30), 0), "short:lashes-l": painted(both(24, 28, 36, 30), 0), "hairs:stray-l": painted(box(30, 5, 50, 9), 20),
  });
  return { doc, painting };
}
/** What a program that reads the PSD shows: only what is inside each layer's box. */
function together(groups) {
  const all = new Picture(W, H);
  for (const { hidden, pixels, box: b, opacity, blend } of groups.flatMap((g) => g.layers)) {
    if (hidden) continue;
    const seen = pixels.data.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!box(b.x, b.y, b.x + b.w, b.y + b.h)(x, y)) seen[(y * W + x) * 4 + 3] = 0;
    over(all.data, seen, opacity, blend);
  }
  return all;
}

test("the PSD's layers put together are the character as the app shows it", () => {
  const { doc, painting } = made(), psd = together(out.psdGroups(doc, painting)), app = bake.flat(doc, painting, doc.character);
  let worst = 0;
  for (let i = 0; i < app.data.length; i += 4) {
    // On the character's own soft edge a PSD can't mix ink exactly as the app does.
    if (app.data[i + 3] > 0 && app.data[i + 3] < 255) continue;
    for (let n = app.data[i + 3] ? 0 : 3; n < 4; n++) worst = Math.max(worst, Math.abs(app.data[i + n] - psd.data[i + n]));
  }
  assert.ok(worst <= 3, `differs by ${worst}`);
});
test("lashes are where the worn eye shape is, those not worn too, and none are cropped", () => {
  const { doc, painting } = made(), layers = out.psdGroups(doc, painting).find((g) => g.name === "lashes").layers;
  // Drawn just above an opening that starts at 24,30; the one worn starts at 22,16.
  assert.deepEqual(layers.map((l) => [l.hidden, l.box]), [[false, { x: 22, y: 12, w: 36, h: 4 }], [true, { x: 22, y: 14, w: 36, h: 2 }]]);
});
test("lips stay when the lipstick fades, and what is switched off is hidden", () => {
  const { doc, painting } = made(), groups = out.psdGroups(doc, painting), at = (name) => groups.find((g) => g.name === name).layers[0];
  assert.equal(at("mouth Layer").opacity, 1);
  assert.equal(at("mouth Lipstick").opacity, 0);
  assert.equal(at("stray").hidden, true);
  assert.equal(bake.flat(doc, painting, doc.character).data[(6 * W + 40) * 4], bake.flat({ ...doc, stack: doc.stack.filter((l) => l !== "stray-l") }, painting, doc.character).data[(6 * W + 40) * 4]);
});

test("PNG and Ren'Py have lashes once for each eye shape, each where that shape is", () => {
  const { doc, painting } = made(), top = (p) => { for (let i = 0; i < W * H; i++) if (p.data[i * 4 + 3]) return [i % W, (i / W) | 0]; };
  for (const plan of [images.planPngs(doc, painting), images.planRenpy(doc, painting)]) {
    const long = [...plan.pictures.values()].filter((j) => j.layer.id === "lashes-l" && j.option.id === "long");
    const at = Object.fromEntries(long.map((j) => {
      const p = bake.fitted(doc, painting, kit.wearingOnly(doc.character, j.cut.part, j.cut.option.id), j.layer, j.option, kit.materialOf(doc, j.layer), j.shade, true, undefined);
      return [j.cut.option.id, top(p)];
    }));
    assert.deepEqual(at, { low: [24, 26], high: [22, 12] });
  }
});
test("pictures mixed for what is under them, simply laid on top, are the character as the app shows it", () => {
  const { doc, painting } = made(), c = doc.character, all = new Picture(W, H), app = bake.flat(doc, painting, c);
  for (const { part, layer } of bake.stacked(doc)) {
    if (kit.isOff(c, layer)) continue;
    for (const o of kit.wornOf(c, part)) over(all.data, bake.placed(doc, painting, c, part, layer, o, true, bake.flat(doc, painting, c, layer)).data, 1, "normal");
  }
  let worst = 0;
  for (let i = 0; i < app.data.length; i += 4) if (app.data[i + 3] === 255) for (let n = 0; n < 4; n++) worst = Math.max(worst, Math.abs(app.data[i + n] - all.data[i + n]));
  assert.ok(worst <= 3, `differs by ${worst}`);
});
