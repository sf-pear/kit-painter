/** Back and forward: where one has been. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, places, kit, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  [places, kit] = await Promise.all(["places", "kit"].map((x) => server.ssrLoadModule(`/src/${x}.ts`)));
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());

const slot = (name) => doc.parts.find((p) => p.name === name);
/** A place: "draw Hair 1" is Hair's second option in Draw. */
const place = (words, view = {}) => { const [tab, name = "Hair", n = 0] = words.split(" "), p = slot(name); return { tab, part: p.id, option: p.options[n]?.id, layer: p.layers[0].id, view }; };
/** One who goes about as in the app: each new place leaves the last one behind. */
const walk = (...words) => {
  let trail = places.NO_TRAIL, here = place(words[0]);
  const me = {
    go: (to) => { if (!places.samePlace(here, to)) trail = places.leftFrom(trail, here); here = to; return me; },
    step: (way, d = doc) => { const next = places.stepFrom(trail, here, way, d); if (next) { trail = next.trail; here = next.to; } return !!next; },
    get here() { return here; }, get trail() { return trail; },
  };
  for (const w of words.slice(1)) me.go(place(w));
  return me;
};
const is = (me, words) => assert.ok(places.samePlace(me.here, place(words)), `${me.here.tab} ${doc.parts.find((p) => p.id === me.here.part).name}, not ${words}`);

test("back and forward go over the places in order, and stop at the ends", () => {
  const me = walk("draw Hair", "kit Hair", "kit Nose", "build");
  assert.equal(me.step("forward"), false);
  for (const w of ["kit Nose", "kit Hair", "draw Hair"]) { assert.ok(me.step("back")); is(me, w); }
  assert.equal(me.step("back"), false);
  is(me, "draw Hair");
  for (const w of ["kit Hair", "kit Nose", "build"]) { assert.ok(me.step("forward")); is(me, w); }
});
test("going somewhere new after Back leaves nothing to go forward to", () => {
  const me = walk("draw Hair", "kit Hair", "kit Nose");
  me.step("back");
  me.go(place("draw Face"));
  assert.equal(me.step("forward"), false);
  me.step("back"); is(me, "kit Hair");
  me.step("back"); is(me, "draw Hair");
});
test("a drawing comes back as it was left, with its layer", () => {
  const me = walk("draw Hair"), layer = slot("Hair").layers.at(-1).id;
  me.go({ ...place("draw Hair", { zoom: 3 }), layer });
  assert.equal(me.trail.back.length, 0, "another layer, or a zoom, is no new place");
  me.go(place("kit Hair"));
  me.step("back");
  assert.deepEqual([me.here.view, me.here.layer], [{ zoom: 3 }, layer]);
});
test("what is a place: an option in Draw, a feature or a character in Kit, Build as a whole", () => {
  const same = (a, b) => places.samePlace(a, b);
  assert.ok(!same(place("draw Hair 0"), place("draw Hair 1")));
  assert.ok(same(place("kit Hair 0"), place("kit Hair 1")));
  assert.ok(!same(place("kit Hair"), { ...place("kit Hair"), saved: "a" }));
  assert.ok(same({ ...place("kit Hair"), saved: "a" }, { ...place("kit Nose"), saved: "a" }));
  assert.ok(same(place("build Hair"), place("build Nose")));
  assert.ok(!same(place("draw Hair"), place("kit Hair")));
});
test("what was deleted is passed over: a feature, an option, a kept character", () => {
  const me = walk("draw Face", "draw Nose", "draw Hair 1");
  me.go({ ...place("kit Hair"), saved: "gone" });
  me.go(place("kit Hair"));
  const hair = slot("Hair"), less = kit.withoutPart(kit.withoutOption(doc, hair.id, hair.options[1].id), slot("Nose").id);
  assert.ok(!places.isThere(less, place("draw Hair 1")) && !places.isThere(less, place("draw Nose")));
  assert.ok(me.step("back", less)); is(me, "draw Face");
  assert.ok(me.step("forward", less)); is(me, "kit Hair");
});
test("with nothing left to go to, there is no Back; and it never leads to where one is", () => {
  const me = walk("draw Nose", "draw Hair");
  assert.equal(me.step("back", kit.withoutPart(doc, slot("Nose").id)), false);
  is(me, "draw Hair");
  // Between two visits to Hair, one that was deleted.
  const again = walk("draw Hair", "draw Nose", "draw Hair");
  assert.equal(again.step("back", kit.withoutPart(doc, slot("Nose").id)), false);
});
test("only the last hundred are kept", () => {
  const me = walk("draw Hair");
  for (let i = 0; i < 150; i++) me.go(place(i % 2 ? "draw Hair" : "draw Nose"));
  assert.equal(me.trail.back.length, 100);
});
