/** What a mouse and keys can do, a finger can: the rules under "Mouse, keys and touch" in docs/ui-plan.md, read from the code itself. */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import ts from "typescript";
import { createServer } from "vite";

const src = new URL("../src/", import.meta.url);
const files = readdirSync(src).filter((f) => /\.tsx?$/.test(f)).map((name) => {
  const text = readFileSync(new URL(name, src), "utf8");
  return { name, text, tree: ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS) };
});
/** Everything in the code that `is` what is looked for, as "file:line". */
const found = (is) => files.flatMap(({ name, tree }) => {
  const at = [];
  const look = (n) => { if (is(n)) at.push(`${name}:${tree.getLineAndCharacterOfPosition(n.getStart()).line + 1}`); n.forEachChild(look); };
  look(tree);
  return at;
});
const inFiles = (places) => [...new Set(places.map((p) => p.split(":")[0]))].sort();
const attribute = (...names) => (n) => ts.isJsxAttribute(n) && names.includes(n.name.getText());
/** `x.addEventListener("kind", …)`. */
const listens = (...kinds) => (n) => ts.isCallExpression(n) && /\.addEventListener$/.test(n.expression.getText()) && n.arguments[0] && ts.isStringLiteral(n.arguments[0]) && kinds.includes(n.arguments[0].text);

let server, keys, menus, kit, showing;
before(async () => {
  server = await createServer({ configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  [keys, menus, kit, showing] = await Promise.all(["keys", "menus", "kit", "showing"].map((x) => server.ssrLoadModule(`/src/${x}.ts`)));
});
after(() => server.close());

test("a right-click is heard only by the … button, and by the canvas", () => {
  assert.deepEqual(inFiles(found(listens("contextmenu"))), ["MoreButton.tsx"]);
  // The menu itself only keeps the browser's away.
  assert.deepEqual(inFiles(found(attribute("onContextMenu"))), ["App.tsx", "ContextMenu.tsx"]);
  assert.equal(found(attribute("onContextMenu")).filter((x) => x.startsWith("App.tsx")).length, 1);
});
test("each … has a thing around it to right-click", () => {
  const isMore = (n) => (ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === "MoreButton";
  assert.ok(found(isMore).length > 5);
  for (const file of inFiles(found(isMore))) assert.ok(files.find((f) => f.name === file).text.includes("data-thing"), file);
});
test("keys are heard in one place; elsewhere only Escape and the arrows of an open menu", () => {
  assert.deepEqual(inFiles(found(listens("keydown", "keyup"))), ["Ask.tsx", "ContextMenu.tsx", "CutButtons.tsx", "keys.ts"]);
});
test("each key has a button that says so", () => {
  const screens = files.filter((f) => f.name.endsWith(".tsx")).map((f) => f.text).join("\n");
  const missing = Object.keys(keys.KEYS).filter((id) => !new RegExp(`\\b(tip|keyHint)\\("${id}"`).test(screens));
  assert.deepEqual(missing, []);
});
test("each row of the canvas's menu has a key, so it has a button", () => {
  const doc = kit.readKitFile(readFileSync(new URL("../public/kits/sample.kit.json", import.meta.url), "utf8")).doc, s = showing.WHOLE_CHARACTER;
  const rows = menus.menuRows(doc, { kind: "canvas" }, { showing: s, unseen: new Set(), kept: [], undo: true, redo: true, grey: false, mirror: false, comparing: false }, {}).filter((r) => r !== "-");
  const hints = Object.keys(keys.KEYS).map(keys.keyHint);
  assert.deepEqual(rows.filter((r) => !hints.includes(r.hint)).map((r) => r.name), []);
});
test("keys are told apart by Shift, and Ctrl is left to the browser", () => {
  const press = (key, more = {}) => keys.keyOf({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...more });
  assert.equal(press("o"), "dodge");
  assert.equal(press("O", { shiftKey: true }), "burn");
  assert.equal(press("B", { shiftKey: true }), "paint");
  assert.equal(press("S", { shiftKey: true }), "pinned");
  assert.equal(press("c", { ctrlKey: true }), undefined);
  assert.equal(press("z", { ctrlKey: true }), "undo");
  assert.equal(press("z"), undefined);
  assert.equal(press("ArrowLeft", { altKey: true }), "back");
  assert.equal(press("ArrowRight", { altKey: true }), "forward");
  assert.equal(press("ArrowLeft"), undefined);
  assert.equal(keys.keyHint("back"), "Alt ←");
  // [ on a Swedish keyboard in Windows.
  assert.equal(press("[", { ctrlKey: true, altKey: true }), "smaller");
});
test("nothing needs a double-click, a wheel or the browser's own drag", () => {
  assert.deepEqual(found(attribute("onDoubleClick", "onWheel", "onDragStart", "onDragOver", "onDrop")), []);
  assert.deepEqual(found(listens("dblclick", "dragstart")), []);
  // The canvas zooms with it: so do two fingers, and the zoom bar.
  assert.equal(found(listens("wheel")).length, 1);
  assert.deepEqual(found((n) => attribute("draggable")(n) && n.initializer?.getText() !== "{false}"), []);
});
test("nothing shows only on hover", () => {
  const css = ["styles.css", "kit-build.css"].map((f) => readFileSync(new URL(f, src), "utf8")).join("\n").replace(/\/\*[^]*?\*\//g, "");
  const reveals = [...css.matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/g)].filter(([, , body]) => /opacity:\s*1\b|display:|visibility:/.test(body)).map(([, rule]) => rule.trim());
  assert.deepEqual(reveals, []);
});
test("a button with only an icon has a title, which is what holding it shows", () => {
  const isIcon = (n) => ts.isJsxText(n) ? !n.text.trim() || undefined
    : ts.isJsxSelfClosingElement(n) ? n.tagName.getText().endsWith("Icon")
    : ts.isJsxExpression(n) ? !n.expression || isIcon(n.expression)
    : ts.isConditionalExpression(n) ? isIcon(n.whenTrue) && isIcon(n.whenFalse) : ts.isParenthesizedExpression(n) && isIcon(n.expression);
  const bare = (n) => ts.isJsxElement(n) && n.openingElement.tagName.getText() === "button" && n.children.some((c) => !ts.isJsxText(c)) && n.children.every((c) => isIcon(c) || (ts.isJsxText(c) && !c.text.trim()))
    && !n.openingElement.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === "title");
  assert.deepEqual(found(bare), []);
});
