/**
 * Reading Krita's brushes: a `.kpp` is a PNG with the brush's settings kept in it as text, and a `.bundle` is a zip of them
 * with their tips and papers. Written from the files themselves and Krita's manual, not from its code.
 *
 * Opened: Krita's Pixel brush, which stamps a tip, and its MyPaint brush, which holds a `.myb`. Any other kind works in a way of
 * its own and is named as one that can't be opened, and so is one that blends (dodge, multiply, erase) and one whose tip is an SVG.
 * Left out of a Pixel brush: the second brush that masks it, paint that builds up while the pen is still, sharpness, softness,
 * changes of colour, and what answers to time, distance, the pen's turn or its wheel.
 */
import { curveAt, type By, type Curve, type Pic, type Pics, type StampBrush, type Turn } from "../paint/stamps";
import type { FoundBrush } from "./abr";
import { isPng, pngText, readPng } from "./png";
import { fitted, madeTip, paperFor, solidOf, speckled } from "./tips";

/** The files a brush asks for by name: its tip, its paper. */
export type Files = (name: string) => Uint8Array | undefined;

/** What a `.kpp` keeps under this name. Without it a PNG is only a picture. */
const PRESET = "preset";
export function presetIn(bytes: Uint8Array): string | undefined {
  if (!isPng(bytes)) return undefined;
  try { return pngText(bytes).get(PRESET); } catch { return undefined; }
}

// ----- its text -----

const plain = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (all, k: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[k.toLowerCase()] ?? (k[0] === "#" ? String.fromCodePoint(Math.min(0x10ffff, k[1] === "x" || k[1] === "X" ? parseInt(k.slice(2), 16) : Number(k.slice(1)))) : all));
const inside = (s: string) => { const at = s.indexOf("<![CDATA["); return at < 0 ? plain(s) : s.slice(at + 9, s.lastIndexOf("]]>")); };
type Attributes = Map<string, string>;
const attributes = (tag: string): Attributes => new Map([...tag.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1]!, plain(m[2] ?? m[3] ?? "")]));
/** The parts of one kind, with what is in each. */
function* parts(xml: string, kind: string): Generator<{ has: Attributes; body: string }> {
  for (let at = 0; ;) {
    const from = xml.indexOf(`<${kind}`, at);
    if (from < 0) return;
    const open = xml.indexOf(">", from);
    if (open < 0) return;
    at = open + 1;
    if (!/[\s/>]/.test(xml[from + kind.length + 1] ?? "")) continue;
    const has = attributes(xml.slice(from + kind.length + 1, open));
    if (xml[open - 1] === "/") { yield { has, body: "" }; continue; }
    // What is inside may have tags of its own, but then in a CDATA.
    const data = /^\s*<!\[CDATA\[/.test(xml.slice(at, at + 40)) ? xml.indexOf("]]>", at) : at, end = data < 0 ? -1 : xml.indexOf(`</${kind}>`, data);
    if (end < 0) return;
    yield { has, body: xml.slice(at, end) };
    at = end + kind.length + 3;
  }
}
const fromBase64 = (s: string) => Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0));

type Settings = Map<string, string>;
const number = (v: string | undefined, other: number) => { const n = v === undefined || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : other; };
const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

// ----- pictures -----

/** GIMP's brush: how big, one byte a pixel or four, its name, then its rows. Gives where it ends too, as a `.gih` is several. */
function gbr(b: Uint8Array, at = 0): { pic: Pic; end: number } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), head = v.getUint32(at), w = v.getUint32(at + 8), h = v.getUint32(at + 12), each = v.getUint32(at + 16), from = at + head, end = from + w * h * each;
  if (!w || !h || w > 10000 || h > 10000 || (each !== 1 && each !== 4) || head < 20 || end > b.length) throw new Error("not a GIMP brush");
  const data = b.subarray(from, end);
  return { pic: each === 1 ? { w, h, alpha: data.slice() } : solidOf({ w, h, rgba: data }), end };
}
/** Several in one, and how they take turns. */
function gih(b: Uint8Array): { tips: Pic[]; pick: "random" | "turns" } {
  const first = b.indexOf(10), second = b.indexOf(10, first + 1), says = String.fromCharCode(...b.subarray(first + 1, Math.min(second, first + 1000))), count = within(parseInt(says, 10) || 0, 0, 100), tips: Pic[] = [];
  if (first < 0 || second < 0 || !count) throw new Error("not a GIMP brush");
  for (let at = second + 1; tips.length < count && at < b.length;) { const { pic, end } = gbr(b, at); tips.push(fitted(pic)); at = end; }
  return { tips, pick: /sel0:incremental/.test(says) ? "turns" : "random" };
}
/** How light each pixel is, with what is see-through as white. */
function lightOf({ w, h, rgba }: { w: number; h: number; rgba: Uint8Array }): Pic {
  const alpha = new Uint8Array(w * h);
  for (let i = 0, o = 0; i < alpha.length; i++, o += 4) { const a = rgba[o + 3]! / 255; alpha[i] = Math.round((0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!) * a + 255 * (1 - a)); }
  return { w, h, alpha };
}
/** A paper: a PNG, or GIMP's `.pat`, which is as its brush with one to four bytes a pixel. */
function paperIn(b: Uint8Array): Pic {
  if (isPng(b)) return lightOf(readPng(b));
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), head = v.getUint32(0), w = v.getUint32(8), h = v.getUint32(12), each = v.getUint32(16);
  if (!w || !h || w > 10000 || h > 10000 || each < 1 || each > 4 || head + w * h * each > b.length) throw new Error("not a paper");
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0, o = 0, p = head; i < w * h; i++, o += 4, p += each) {
    const grey = each < 3;
    rgba[o] = b[p]!; rgba[o + 1] = b[grey ? p : p + 1]!; rgba[o + 2] = b[grey ? p : p + 2]!; rgba[o + 3] = each === 2 ? b[p + 1]! : each === 4 ? b[p + 3]! : 255;
  }
  return lightOf({ w, h, rgba });
}

// ----- the tip -----

type Tip = { tips: Pic[]; size: number; angle: number; spacing: number; ratio?: number; pick?: "random" | "turns" };
function tipOf(xml: string, files: Files): Tip {
  const own = [...parts(xml, "Brush")][0] ?? { has: attributes(/<Brush\b([^>]*)>/.exec(xml)?.[1] ?? ""), body: xml }, get = (key: string) => own.has.get(key), kind = get("type");
  // To the left, in turns of its own kind.
  const angle = (within(number(get("angle"), 0), -100, 100) * 180) / Math.PI;
  /** From one stamp to the next, for one 1 long. Krita goes by how wide a tip is along the stroke; this takes the middle of its two sides. */
  const spacing = (size: number, ratio: number) => within((get("useAutoSpacing") === "1" ? (number(get("autoSpacingCoeff"), 1) * Math.sqrt(size)) / size : number(get("spacing"), 0.1)) * Math.sqrt(ratio), 0.01, 10);
  if (kind === "auto_brush") {
    const mask = [...parts(xml, "MaskGenerator")][0]?.has;
    if (!mask) throw new Error("no tip");
    const size = within(number(mask.get("diameter"), number(mask.get("radius"), 5) * 2), 1, 10000), ratio = within(number(mask.get("ratio"), 1), 0.01, 1), curve = mask.get("softness_curve"), points = mask.get("id") === "soft" && curve ? curveIn(curve) : undefined;
    // Its curve goes from the middle out; here it is asked for what is left to the edge.
    const across = number(mask.get("hfade"), 1), down = number(mask.get("vfade"), 1), square = mask.get("type") === "rect";
    const tip = points ? madeTip(0, 0, square, (left) => curveAt(points, 1 - left), curve) : madeTip(across, down, square);
    const density = within(number(get("density"), 1), 0, 1), uneven = within(number(get("randomness"), 0), 0, 1);
    return { tips: density < 1 || uneven > 0 ? [1, 2, 3, 4].map(() => speckled(tip, size, density, uneven)) : [tip], size, angle, spacing: spacing(size, ratio), ratio };
  }
  if (kind !== "png_brush" && kind !== "gbr_brush") throw new Error("not a tip that can be opened");
  const file = files(get("filename") ?? "");
  if (!file) throw new Error("its tip is missing");
  const { tips, pick } = isPng(file) ? { tips: [fitted(solidOf(readPng(file)))], pick: undefined } : /\.gih$/i.test(get("filename")!) ? gih(file) : { tips: [fitted(gbr(file).pic)], pick: undefined };
  const { w, h } = isPng(file) ? sizeOfPng(file) : gbrSize(file, /\.gih$/i.test(get("filename")!)), long = Math.max(w, h), size = within(long * number(get("scale"), 1), 1, 10000);
  if (!tips.some((t) => t.alpha.some((a) => a > 4))) throw new Error("empty");
  return { tips, size, angle, spacing: spacing(size, Math.min(w, h) / long), ...(pick ? { pick } : {}) };
}
/** How big its picture is in the file, before it is made smaller to paint with. */
const sizeOfPng = (b: Uint8Array) => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: v.getUint32(16), h: v.getUint32(20) }; };
const gbrSize = (b: Uint8Array, several: boolean) => { const at = several ? b.indexOf(10, b.indexOf(10) + 1) + 1 : 0, v = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: v.getUint32(at + 8), h: v.getUint32(at + 12) }; };

// ----- what answers to what -----

/** "0,0;0.5,0.2;1,1;" */
function curveIn(text: string): [number, number][] | undefined {
  const points = text.split(";").filter((p) => p.trim()).slice(0, 64).map((p) => p.split(",").map(Number)).filter((p): p is [number, number] => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x, y]): [number, number] => [within(x, 0, 1), within(y, 0, 1)]);
  return points.length > 1 ? points.sort((a, b) => a[0] - b[0]) : undefined;
}
type Sensor = { id: string; curve?: Curve | undefined; has: Attributes };
/** What one setting answers to. Empty when it answers to nothing. `usual`: whether it is on when the file doesn't say. */
function sensors(s: Settings, name: string, usual: boolean): Sensor[] {
  if ((s.get(`Pressure${name}`) ?? String(usual)) !== "true" || s.get(`${name}UseCurve`) === "false") return [];
  const xml = s.get(`${name}Sensor`) ?? "", whole = [...parts(xml, "params")][0];
  if (!whole) return [];
  const same = s.get(`${name}UseSameCurve`) !== "false" ? curveIn(s.get(`${name}commonCurve`) ?? "") : undefined;
  const one = (has: Attributes, body: string): Sensor => ({ id: has.get("id") ?? "", has, curve: same ?? curveIn([...parts(body, "curve")][0]?.body ?? "") });
  return whole.has.get("id") === "sensorslist" ? [...parts(whole.body, "ChildSensor")].slice(0, 12).map((c) => one(c.has, c.body)) : [one(whole.has, whole.body)];
}
const BY: Record<string, By["by"]> = { pressure: "pressure", speed: "speed", fuzzy: "random", fuzzystroke: "stroke", fade: "fade", declination: "tilt" };
/** A setting as a number that is multiplied by what it answers to. */
function answers(s: Settings, name: string, usual: boolean): By[] {
  const all: By[] = [];
  for (const { id, curve, has } of sensors(s, name, usual)) {
    const by = BY[id];
    if (!by) continue;
    // Krita counts how upright a pen is, and here it is how far it leans.
    all.push({ by, ...(by === "tilt" ? { curve: (curve ?? [[0, 0], [1, 1]] as Curve).map(([x, y]): [number, number] => [1 - x, y]).reverse() } : curve ? { curve } : {}), ...(by === "fade" ? { over: within(number(has.get("length"), 1000), 1, 100000) } : {}) });
  }
  return all;
}
const some = <K extends keyof StampBrush>(key: K, by: By[]) => (by.length ? { [key]: by } : {});
const much = (s: Settings, name: string, most = 1) => within(number(s.get(`${name}Value`), 1), 0, most);

function stampOf(s: Settings, files: Files): Omit<FoundBrush, "name"> {
  // One that dodges, multiplies or rubs out would paint plainly here, which isn't what it is for.
  const blend = s.get("EraserMode") === "true" ? "erase" : s.get("CompositeOp") || "normal";
  if (blend !== "normal") throw new Error(`blends: ${blend}`);
  const { tips, size, angle, spacing, ratio, pick } = tipOf(s.get("brush_definition") ?? "", files), turn: Turn[] = [];
  for (const { id, curve, has } of sensors(s, "Rotation", false)) {
    const by = much(s, "Rotation"), first = curve?.[0]?.[1] ?? 0, last = curve?.at(-1)?.[1] ?? 1;
    if (id === "drawingangle") turn.push({ by: has.get("lockedAngleMode") === "1" ? "start" : "path" });
    else if (id === "ascension") turn.push({ by: "lean" });
    else if (id === "fuzzy" || id === "fuzzystroke") turn.push({ by: id === "fuzzy" ? "random" : "stroke", much: within(by * Math.abs(last - first) * 0.5, 0, 0.5) });
  }
  const offset = number(sensors(s, "Rotation", false).find((r) => r.id === "drawingangle")?.has.get("angleOffset"), 0);
  const along = s.get("Scattering/AxisX") !== "false", beside = s.get("Scattering/AxisY") !== "false", far = s.get("PressureScatter") === "true" && (along || beside) ? much(s, "Scatter", 5) : 0;
  const mirrors = sensors(s, "Mirror", false).some((m) => m.id === "fuzzy"), x = mirrors && s.get("HorizontalMirrorEnabled") === "true", y = mirrors && s.get("VerticalMirrorEnabled") === "true";
  const sizeBy = answers(s, "Size", true);
  const brush: StampBrush = {
    ...(pick ? { pick } : tips.length > 1 ? { pick: "random" as const } : {}), spacing, angle: angle + offset,
    flow: Math.max(0.01, much(s, "Flow")), opacity: Math.max(0.01, much(s, "Opacity")),
    ...(ratio !== undefined && ratio < 1 ? { ratio } : {}), ...(turn.length ? { turn } : {}),
    ...(far > 0 ? { scatter: far, ...(along ? { along: true } : {}), ...some("scatterBy", answers(s, "Scatter", false)) } : {}),
    ...(x || y ? { flips: { x, y } } : {}), ...(s.get("PaintOpAction") === "1" ? { builds: true } : {}),
    ...some("sizeBy", sizeBy), ...some("opacityBy", answers(s, "Opacity", true)), ...some("flowBy", answers(s, "Flow", true)), ...some("ratioBy", answers(s, "Ratio", false)),
  };
  const pics: Pics = { tips };
  if (s.get("Texture/Pattern/Enabled") === "true") {
    let paper: Pic | undefined;
    const kept = s.get("Texture/Pattern/Pattern");
    // Kept in the brush as base64 of base64, or beside it. One that can't be read: the brush paints without.
    try { paper = kept ? paperIn(fromBase64(new TextDecoder("latin1").decode(fromBase64(kept)))) : undefined; } catch { /* Looked for beside it. */ }
    try { const beside = files(s.get("Texture/Pattern/Name") ?? "") ?? files(s.get("Texture/Pattern/PatternFileName") ?? ""); if (!paper && beside) paper = paperIn(beside); } catch { /* Without. */ }
    if (paper) {
      // Seen from Krita's own pictures of its brushes: brighter means darker here, and dark paper takes the paint when it is taken away.
      const takesAway = s.get("Texture/Pattern/TexturingMode") === "1";
      pics.paper = paperFor(paper, -number(s.get("Texture/Pattern/Brightness"), 0) * 255, within(number(s.get("Texture/Pattern/Contrast"), 1), 0, 10), (s.get("Texture/Pattern/Invert") === "true") !== takesAway);
      brush.paper = { across: Math.max(1, paper.w * within(number(s.get("Texture/Pattern/Scale"), 1), 0.01, 20)), depth: within(number(s.get("Texture/Strength/Value"), 1), 0, 1), ...(takesAway ? { cuts: true } : {}) };
    }
  }
  return { brush, pics, size: Math.max(1, size * within(number(s.get("SizeValue"), 1), 0.01, 1)) };
}
/** One preset. Throws when it is of a kind that can't be opened, or its tip is missing. */
export function readKpp(preset: string, files: Files): { name?: string | undefined } & ({ myb: string } | Omit<FoundBrush, "name">) {
  const whole = attributes(/<Preset\b([^>]*)>/.exec(preset)?.[1] ?? ""), kind = whole.get("paintopid"), s: Settings = new Map(), kept = new Map<string, Uint8Array>();
  for (const { has, body } of parts(preset, "param")) s.set(has.get("name") ?? "", inside(body));
  // Since version 5 a preset can hold its own tips and papers.
  for (const { has, body } of parts(preset, "resource")) { const name = has.get("filename") || has.get("name"); if (name) try { kept.set(name, fromBase64(inside(body))); } catch { /* As if it weren't there. */ } }
  const find: Files = (name) => kept.get(name) ?? files(name);
  const name = whole.get("name") || undefined;
  if (kind === "mypaintbrush") {
    const file = s.get("MyPaint/json");
    if (!file) throw new Error("no brush in it");
    return { name, myb: file.trim().startsWith("{") ? file : new TextDecoder().decode(fromBase64(file)) };
  }
  if (kind !== "paintbrush") throw new Error(`${kind} can't be opened`);
  return { name, ...stampOf(s, find) };
}
