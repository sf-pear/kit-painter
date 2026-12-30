import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, people, lists, doc;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  people = await server.ssrLoadModule("/src/people.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
  doc = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc;
});
after(() => server.close());
const slot = (name) => doc.parts.find((p) => p.name === name);
const withCast = () => ({ ...doc, cast: people.rolled(doc) });

test("four test characters, each with a skin tone and a hair colour of their own", () => {
  for (let i = 0; i < 20; i++) {
    const { people: all } = people.castOf(withCast());
    assert.equal(all.length, 4);
    assert.equal(new Set(all.map((p) => p.character.colours.skin)).size, 4);
    assert.equal(new Set(all.map((p) => p.character.colours.hair)).size, 4);
    assert.equal(new Set(all.map((p) => kit.pickOf(p.character, slot("Eyebrows")).id)).size, 4);
  }
});
test("all of them wear what is drawn, and other people keep it", () => {
  const lids = slot("Eyelids"), option = lids.options[3], d = withCast();
  for (const p of people.castOf(d).people) assert.equal(kit.pickOf(people.wearing(d, p.character, lids, option), lids).id, option.id);
  const c = { ...d, character: kit.withPick(d.character, lids.id, option.id) };
  for (let i = 0; i < 20; i++) {
    const next = people.around(c, lids);
    assert.equal(kit.pickOf(next, lids).id, option.id);
    assert.equal(next.colours.skin, c.character.colours.skin);
  }
  const hair = slot("Hair");
  for (let i = 0; i < 20; i++) assert.equal(people.around(c, hair).colours.hair, c.character.colours.hair, "the drawn hair keeps its colour");
});
test("Random leaves the kept ones and the one on the canvas", () => {
  const d = people.withKept(withCast(), 2), was = people.castOf(d).people, now = people.rolled(d).people;
  assert.deepEqual([now[0], now[2]], [was[0], was[2]]);
  assert.notDeepEqual([now[1], now[3]], [was[1], was[3]]);
});
test("a person tapped comes to the canvas, and who was there goes back as they were changed", () => {
  const lids = slot("Eyelids"), d = withCast(), changed = { ...d, character: { ...d.character, name: "Ada" } };
  const on2 = people.withPerson(changed, 2, lids, lids.options[1]);
  assert.equal(kit.pickOf(on2.character, lids).id, lids.options[1].id);
  assert.equal(people.castOf(on2).people[0].character.name, "Ada");
  assert.equal(people.withPerson(on2, 0, lids, lids.options[1]).character.name, "Ada");
});
test("the people are kept with the kit", () => {
  const d = withCast(), back = kit.readDoc(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(JSON.parse(JSON.stringify(back.cast)), JSON.parse(JSON.stringify(d.cast)));
  assert.equal(kit.readDoc({ ...d, cast: { people: "no", on: 9 } }).cast, undefined);
});
test("the comparison never shows the same person twice: tones and hair differ along rows and down columns", () => {
  for (const columns of [1, 3, 8]) for (let n = 0; n < 10; n++) {
    const all = people.crowd(doc, columns);
    assert.equal(all.length, columns * 4);
    assert.equal(new Set(all.map((c) => JSON.stringify([c.picks, c.colours.skin, c.colours.hair, c.colours.eyes]))).size, all.length);
    for (let i = 0; i < all.length; i++) if (i % columns) assert.notEqual(all[i].colours.skin, all[i - 1].colours.skin);
    for (let x = 0; x < columns; x++) assert.ok(new Set([0, 1, 2, 3].map((r) => all[r * columns + x].colours.skin)).size >= 3);
  }
});
test("someone from the comparison takes the place of a person who isn't pinned", () => {
  const d = people.withKept(withCast(), 1), guest = { ...people.someone(doc), name: "Guest" }, next = people.withGuest(d, slot("Hair"), guest);
  assert.equal(next.character.name, "Guest");
  assert.equal(next.cast.on, 2);
  assert.deepEqual(people.castOf(next).people[0].character, d.character);
});
test("a palette's settings changed: the test characters go on showing the colours they did", () => {
  const d = withCast(), layers = d.parts.flatMap((p) => p.layers).filter((l) => !l.mask && !l.keep);
  /** Every test character's colour on every layer, as it shows. */
  const shown = (x) => x.cast.people.map((p) => layers.map((l) => { const a = lists.axisOf(x, l); return a ? lists.colourOf(x, p.character, a).colour.toLowerCase() : ""; }));
  const was = shown(d);
  // One colour for the whole character, off and on again.
  const each = lists.withEach(d, "hair", true);
  assert.deepEqual(shown(each), was);
  assert.deepEqual(shown(lists.withEach(each, "hair", false)), was);
  // Follows another, let go: the brows keep the hair colour each person had.
  const own = lists.withColoursFrom(d, "brows", "own");
  assert.deepEqual(shown(own), was);
  for (const p of own.cast.people) assert.ok(p.character.colours.brows, "a choice of its own now");
  // And following again, a kept person stays kept.
  const kept = lists.withColoursFrom(people.withKept(own, 1), "brows", "hair");
  assert.deepEqual(shown(kept), was);
  assert.equal(kept.cast.people[1].kept, true);
  // Undone, the test characters step back too.
  assert.deepEqual(lists.steppedBack(own, own, d).cast, d.cast);
  // A colour taken away: who wore it wears the one given.
  const [first, second] = d.palettes.find((m) => m.id === "hair").colours;
  const gone = lists.withoutColour(d, "hair", first.id, second.id);
  for (const p of gone.cast.people) assert.notEqual(p.character.colours.hair, first.id);
});
test("people to see a palette on: every option before one comes twice, all wearing it, and the rest varies too", () => {
  const hair = people.seenSlot(doc, "hair"), all = people.models(doc, "hair", 12), n = hair.options.length;
  const worn = all.map((c) => kit.pickOf(c, hair)?.id);
  assert.ok(worn.every(Boolean));
  assert.equal(new Set(worn.slice(0, n)).size, Math.min(n, 12));
  const tones = lists.listFor(doc, "skin").colours.length;
  assert.equal(new Set(all.slice(0, tones).map((c) => c.colours.skin)).size, tones);
  // Every other slot and choice of colour has its turns as well.
  const eyes = lists.listFor(doc, "eyes").colours.length, lids = slot("Eyelids");
  assert.equal(new Set(all.slice(0, eyes).map((c) => c.colours.eyes)).size, eyes);
  assert.equal(new Set(all.slice(0, lids.options.length).map((c) => kit.pickOf(c, lids).id)).size, Math.min(12, lids.options.length));
  assert.equal(all[0].colours.brows, undefined, "eyebrows go with the hair");
  // Whatever it is called: a kit whose skin palette has another name varies it too.
  const other = JSON.parse(JSON.stringify(doc).replaceAll('"skin"', '"scales"'));
  assert.equal(new Set(people.models(other, "hair", tones).map((c) => c.colours.scales)).size, tones);
  // What isn't drawn stays out.
  const only = hair.options[1].id;
  for (const c of people.models(doc, "hair", 5, (_, o) => o.id === only)) assert.equal(kit.pickOf(c, hair).id, only);
});
