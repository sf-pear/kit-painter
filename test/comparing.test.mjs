import { usualKit } from "./usual-kit.mjs";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server, kit, lists, comparing;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  kit = await server.ssrLoadModule("/src/kit.ts");
  lists = await server.ssrLoadModule("/src/lists.ts");
  comparing = await server.ssrLoadModule("/src/comparing.ts");
});
after(() => server.close());

/** A face with two blushes, the first one on. */
const made = () => {
  const usual = usualKit(kit, 64, 64, ["Face", "Blush"]), face = usual.parts.find((p) => p.name === "Face"), blush = usual.parts.find((p) => p.name === "Blush"), options = [blush.options[0], { id: "round", name: "Round" }];
  const doc = { ...usual, parts: usual.parts.map((p) => (p === blush ? { ...p, options } : p)), character: { ...usual.character, picks: { [face.id]: face.options[0].id, [blush.id]: options[0].id } } };
  const wear = (c, o) => kit.wearingOnly(c, doc.parts.find((p) => p.name === "Blush"), o.id), colours = (id) => lists.coloursFor(doc, doc.palettes.find((m) => m.id === id));
  const lineup = (by, more = {}) => comparing.lineupOf(doc, { palette: "blush", who: colours("blush")[1].colour.id, by, people: [doc.character, { ...doc.character, name: "Ana" }], options, wear, ...more });
  return { doc, blush, options, colours, lineup };
};
/** The colour a character has of a palette, whichever choice that is. */
const wears = (doc, c, id) => lists.colourOf(doc, c, lists.coloursFor(doc, doc.palettes.find((m) => m.id === id))[0].axes[0]).id;

test("a palette is compared by its own colours, the others worn with it, options and people", () => {
  const { doc, options } = made();
  assert.deepEqual(comparing.comparisons(doc, "blush", doc.character, options), ["own", "palette:skin", "options", "people"]);
  // Turned off, its colours would show nothing.
  const off = { ...doc.character, fades: { [doc.parts.find((p) => p.name === "Blush").id]: 0 } };
  assert.deepEqual(comparing.comparisons(doc, "skin", off, []), ["own", "people"]);
  // Nothing about skin is special: it is only there where it is worn, and never beside itself.
  assert.deepEqual(comparing.comparisons(doc, "skin", doc.character, options.slice(1)), ["own", "palette:blush", "people"]);
});
test("each picture differs in the one thing compared, and has the picked colour on", () => {
  const { doc, blush, options, colours, lineup } = made(), picked = colours("blush")[1].colour.id;
  const own = lineup("own");
  assert.deepEqual(own.map((x) => x.key), [...colours("blush").map((x) => x.colour.id), "grey"]);
  assert.deepEqual(own.slice(0, -1).map((x) => wears(doc, x.character, "blush")), colours("blush").map((x) => x.colour.id));
  const skins = lineup("palette:skin");
  assert.deepEqual(skins.map((x) => wears(doc, x.character, "skin")), colours("skin").map((x) => x.colour.id));
  assert.ok(skins.every((x) => wears(doc, x.character, "blush") === picked));
  const shapes = lineup("options");
  assert.deepEqual(shapes.map((x) => kit.wornOf(x.character, doc.parts.find((p) => p.id === blush.id)).map((o) => o.id)), options.map((o) => [o.id]));
  assert.ok(shapes.every((x) => wears(doc, x.character, "blush") === picked));
  assert.deepEqual(lineup("people").map((x) => [x.character.name, wears(doc, x.character, "blush")]), [["Ana", picked]]);
});
