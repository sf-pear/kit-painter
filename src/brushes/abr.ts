/**
 * Reading Photoshop's brush files (`.abr`): the tips, and what sets their size, spacing, angle, scatter, flow and paper.
 * Adobe never wrote the format down. Versions 1 and 2 are a list of brushes; from 6 on it is in parts: the tips, the papers,
 * and a list of settings that names them. Checked against the files and readings that ag-psd (MIT) is tested with.
 *
 * Left out: bristle and eroding tips (no picture to stamp; the brush is named as one that can't be opened), and, of a brush
 * that does open, the second brush laid over it, wet edges, noise, changes of colour, mixing, and what a pen's wheel or turn does.
 */
import type { By, Curve, Pic, Pics, StampBrush, Turn } from "../paint/stamps";
import { fitted, roundTip, trimmed } from "./tips";

/** A brush as the file has it, ready to be tried. `size`: how big a stamp is. */
export type FoundBrush = { name: string; brush: StampBrush; pics: Pics; size: number; folder?: string | undefined };

/** Photoshop's own end is 5000. */
const MOST_SIDE = 10000, MOST_DEEP = 32;

/** Goes through the bytes, big end first. Reading past the end throws. */
class Bytes {
  at: number;
  readonly end: number;
  private b: Uint8Array;
  private v: DataView;
  constructor(b: Uint8Array, at = 0, end = b.length) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.at = at; this.end = Math.min(end, b.length); }
  get left() { return this.end - this.at; }
  private step(n: number) { const at = this.at; if (n < 0 || at + n > this.end) throw new Error("cut short"); this.at += n; return at; }
  skip(n: number) { this.step(n); }
  u8() { return this.v.getUint8(this.step(1)); }
  u16() { return this.v.getUint16(this.step(2)); }
  i16() { return this.v.getInt16(this.step(2)); }
  u32() { return this.v.getUint32(this.step(4)); }
  i32() { return this.v.getInt32(this.step(4)); }
  f32() { return this.v.getFloat32(this.step(4)); }
  f64() { return this.v.getFloat64(this.step(8)); }
  bytes(n: number) { const at = this.step(n); return this.b.subarray(at, at + n); }
  word(n: number) { return String.fromCharCode(...this.bytes(n)); }
  /** Letters of two bytes, their number first. */
  text() { const n = this.u32(); if (n * 2 > this.left) throw new Error("cut short"); let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(this.u16()); return s.replace(/\0+$/, ""); }
  /** A setting's name: four letters, or as many as it says. */
  key() { return this.word(this.u32() || 4); }
  part(n: number) { const at = this.step(n); return new Bytes(this.b, at, at + n); }
}

// ----- the list of settings -----

type Value = number | string | boolean | Uint8Array | undefined | Value[] | Settings;
type Settings = { [key: string]: Value } & { is?: string };
function settings(r: Bytes, deep = 0): Settings {
  r.text();
  const out: Settings = Object.create(null);
  out.is = r.key();
  for (let n = r.u32(); n > 0; n--) { const key = r.key(); out[key] = value(r, r.word(4), deep + 1); }
  return out;
}
function value(r: Bytes, kind: string, deep: number): Value {
  if (deep > MOST_DEEP) throw new Error("too deep");
  switch (kind) {
    case "Objc": case "GlbO": return settings(r, deep);
    case "VlLs": { const all: Value[] = []; for (let n = r.u32(); n > 0; n--) all.push(value(r, r.word(4), deep + 1)); return all; }
    case "doub": return r.f64();
    // Its unit is known from which setting it is: percent, pixels or degrees.
    case "UntF": r.skip(4); return r.f64();
    case "UnFl": r.skip(4); return r.f32();
    case "TEXT": return r.text();
    case "enum": r.key(); return r.key();
    case "long": return r.i32();
    case "comp": r.skip(8); return undefined;
    case "bool": return !!r.u8();
    case "type": case "GlbC": r.text(); return r.key();
    case "tdta": case "alis": return r.bytes(r.u32());
    default: throw new Error(`unknown setting ${kind}`);
  }
}
const isSettings = (v: Value): v is Settings => typeof v === "object" && !Array.isArray(v) && !(v instanceof Uint8Array);
const num = (s: Settings, key: string, other: number) => { const v = s[key]; return typeof v === "number" && Number.isFinite(v) ? v : other; };
const part = (s: Settings, key: string, other: number) => num(s, key, other * 100) / 100;
const word = (s: Settings, key: string) => { const v = s[key]; return typeof v === "string" ? v : ""; };
/** Photoshop's own names carry where they are looked up: "$$$/Brushes/Soft=Soft". */
const named = (s: Settings) => word(s, "Nm  ").replace(/^\$\$\$\/.*?=/, "").trim();

// ----- pictures -----

/** Rows packed as runs: how long each is, then the rows. */
function unpacked(r: Bytes, row: number, h: number): Uint8Array {
  const long = Array.from({ length: h }, () => r.u16()), out = new Uint8Array(row * h);
  long.forEach((n, y) => {
    const line = r.part(n);
    for (let x = y * row, end = x + row; x < end && line.left > 0;) {
      const c = line.u8();
      if (c < 128) { const some = line.bytes(Math.min(c + 1, line.left)); out.set(some.subarray(0, end - x), x); x += c + 1; }
      else if (c > 128) { const v = line.u8(); out.fill(v, x, Math.min(end, x + 257 - c)); x += 257 - c; }
    }
  });
  return out;
}
/** A picture's numbers as 0–255. */
function pixels(r: Bytes, w: number, h: number, depth: number, packed: number): Uint8Array {
  if (w <= 0 || h <= 0 || w > MOST_SIDE || h > MOST_SIDE || (depth !== 8 && depth !== 16) || packed > 1) throw new Error("not a picture that can be read");
  // A packed row is at least this long: nothing is made for a size that isn't there.
  const each = depth / 8, row = w * each;
  if ((packed ? h * (2 + Math.ceil(row / 128)) : h * row) > r.left) throw new Error("cut short");
  const raw = packed ? unpacked(r, row, h) : r.bytes(row * h);
  if (each === 1) return raw.slice();
  // Photoshop counts to 32768 in 16 bits; other programs go all the way.
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), out = new Uint8Array(w * h);
  let most = 0;
  for (let i = 0; i < out.length; i++) most = Math.max(most, v.getUint16(i * 2));
  const by = 255 / (most > 32768 ? 65535 : 32768);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(v.getUint16(i * 2) * by);
  return out;
}
function tipIn(r: Bytes): Pic {
  const top = r.i32(), left = r.i32(), h = r.i32() - top, w = r.i32() - left, depth = r.i16(), packed = r.u8();
  return { w, h, alpha: pixels(r, w, h, depth, packed) };
}
/** A paper, as how light it is. */
function paperIn(r: Bytes): { id: string; pic: Pic } {
  if (r.u32() !== 1) throw new Error("unknown paper");
  const mode = r.u32();
  r.skip(4); r.text();
  const id = r.word(r.u8());
  let light: number[] | undefined;
  if (mode === 2) {
    light = Array.from({ length: 256 }, () => (r.u8() * 77 + r.u8() * 150 + r.u8() * 29) >> 8);
    // Some files have four bytes more here.
    const at = r.at;
    if (r.u32() === 3) r.at = at;
  } else if (mode !== 1 && mode !== 3) throw new Error("unknown colours");
  if (r.u32() !== 3) throw new Error("unknown paper");
  r.skip(4);
  const top = r.i32(), left = r.i32(), h = r.i32() - top, w = r.i32() - left, sheets: Uint8Array[] = [];
  r.skip(4);
  while (sheets.length < (mode === 3 ? 3 : 1)) {
    if (!r.u32()) continue;
    const one = r.part(r.u32());
    one.skip(4);
    const t = one.i32(), l = one.i32(), H = one.i32() - t, W = one.i32() - l, depth = one.u16(), packed = one.u8();
    if (W !== w || H !== h) throw new Error("unknown paper");
    sheets.push(pixels(one, w, h, depth, packed));
  }
  const [a, b, c] = sheets as [Uint8Array, Uint8Array, Uint8Array];
  const alpha = mode === 3 ? a.map((v, i) => (v * 77 + b[i]! * 150 + c[i]! * 29) >> 8) : light ? a.map((v) => light[v]!) : a;
  return { id, pic: { w, h, alpha } };
}

// ----- what a brush does -----

/** What a setting answers to: `bVTy` in the file. 4, 7 and 8 are a pen's wheel and turn, which no iPad pen has. */
const FADE = 1, PRESSURE = 2, TILT = 3, START = 5, PATH = 6;
/** From `least` to all of it, by what it answers to, and less by chance. */
function answers(s: Value, least: number, tilted: Curve = [[0, 1], [1, least]]): By[] {
  if (!isSettings(s)) return [];
  const by = num(s, "bVTy", 0), jitter = Math.min(1, part(s, "jitter", 0)), out: By[] = [];
  if (by === PRESSURE) out.push({ by: "pressure", curve: [[0, least], [1, 1]] });
  if (by === TILT) out.push({ by: "tilt", curve: tilted });
  if (by === FADE) out.push({ by: "fade", curve: [[0, 1], [1, least]], over: num(s, "fStp", 25) });
  if (jitter > 0) out.push({ by: "random", curve: [[0, Math.max(least, 1 - jitter)], [1, 1]] });
  return out;
}
const some = <K extends keyof StampBrush>(key: K, by: By[]) => (by.length ? { [key]: by } : {});

/** One brush of the list. Throws when it has no tip to stamp. */
function brushOf(s: Settings, tips: Map<string, Pic>, papers: Map<string, Pic>): { brush: StampBrush; pics: Pics; size: number } {
  const its = s.Brsh, tool = isSettings(s.toolOptions) ? s.toolOptions : undefined;
  if (!isSettings(its) || (its.is !== "computedBrush" && its.is !== "sampledBrush")) throw new Error("no picture");
  const tip = its.is === "computedBrush" ? roundTip(part(its, "Hrdn", 1)) : tips.get(word(its, "sampledData"));
  if (!tip) throw new Error("its picture is missing");
  const turn: Turn[] = [], brush: StampBrush = {
    // Off, stamps are as far apart as the pen is fast; close together is nearest to that.
    spacing: its.Intr === false ? 0.1 : Math.min(10, Math.max(0.01, part(its, "Spcn", 0.25))),
    angle: num(its, "Angl", 0), ratio: Math.min(1, Math.max(0.01, part(its, "Rndn", 1))),
    flow: tool ? Math.min(1, Math.max(0.01, part(tool, "flow", 1))) : 1, opacity: tool ? Math.min(1, Math.max(0.01, part(tool, "Opct", 1))) : 1,
    ...(its.flipX === true ? { flipX: true } : {}), ...(its.flipY === true ? { flipY: true } : {}),
  };
  let size: By[] = [], opacity: By[] = [];
  if (s.useTipDynamics === true) {
    size = answers(s.szVr, part(s, "minimumDiameter", 0), [[0, 1], [1, Math.max(0.1, part(s, "tiltScale", 2))]]);
    const angle = s.angleDynamics;
    if (isSettings(angle)) {
      const by = num(angle, "bVTy", 0), jitter = part(angle, "jitter", 0);
      if (by === PATH || by === START || by === TILT) turn.push({ by: by === PATH ? "path" : by === START ? "start" : "lean" });
      // At 50% it can already point any way.
      if (jitter > 0) turn.push({ by: "random", much: Math.min(0.5, jitter) });
    }
    Object.assign(brush, some("ratioBy", answers(s.roundnessDynamics, part(s, "minimumRoundness", 0.25))));
    if (s.flipX === true || s.flipY === true) brush.flips = { x: s.flipX === true, y: s.flipY === true };
  }
  if (turn.length) brush.turn = turn;
  if (s.useScatter === true && isSettings(s.scatterDynamics)) {
    // All of it is half a stamp each way.
    const far = part(s.scatterDynamics, "jitter", 0) / 2, by = num(s.scatterDynamics, "bVTy", 0);
    if (far > 0) { brush.scatter = Math.min(5, far); if (s.bothAxes === true) brush.along = true; if (by === PRESSURE) brush.scatterBy = [{ by: "pressure" }]; }
    const count = Math.round(num(s, "Cnt ", 1));
    if (count > 1) brush.count = Math.min(16, count);
  }
  if (s.usePaintDynamics === true) {
    const least = (v: Value) => (isSettings(v) ? part(v, "Mnm ", 0) : 0);
    opacity = answers(s.opVr, least(s.opVr));
    Object.assign(brush, some("flowBy", answers(s.prVr, least(s.prVr))));
  }
  // The two buttons above Photoshop's canvas: the pen's pressure for size and opacity whatever the brush says.
  const pressed = (by: By[]) => by.some((b) => b.by === "pressure");
  if (tool?.usePressureOverridesSize === true && !pressed(size)) size.push({ by: "pressure" });
  if (tool?.usePressureOverridesOpacity === true && !pressed(opacity)) opacity.push({ by: "pressure" });
  Object.assign(brush, some("sizeBy", size), some("opacityBy", opacity));
  const pics: Pics = { tips: [tip] }, paper = s.useTexture === true && isSettings(s.Txtr) ? papers.get(word(s.Txtr, "Idnt")) : undefined;
  if (paper) {
    pics.paper = paperFor(paper, num(s, "textureBrightness", 0), num(s, "textureContrast", 0), (s.InvT === true) !== (word(s, "textureBlendMode") === "Sbtr" || word(s, "textureBlendMode") === "blendSubtraction"));
    brush.paper = { across: Math.max(1, paper.w * Math.max(0.01, part(s, "textureScale", 1))), depth: Math.min(1, Math.max(0, part(s, "textureDepth", 1))) };
  }
  return { brush, pics, size: Math.max(1, num(its, "Dmtr", Math.max(tip.w, tip.h))) };
}
/** Lighter and stronger as the brush asks; `turned`: light holds the paint off in place of dark. */
function paperFor({ w, h, alpha }: Pic, brighter: number, stronger: number, turned: boolean): Pic {
  const by = stronger >= 0 ? 1 + stronger / 50 : Math.max(0, 1 + stronger / 100);
  return { w, h, alpha: alpha.map((v) => { const x = Math.min(255, Math.max(0, (v - 128) * by + 128 + brighter)); return turned ? 255 - x : x; }) };
}

/** Versions 1 and 2, up to Photoshop 6: the brushes one after another, each with its tip. */
function oldBrushes(r: Bytes, version: number, fail: (name: string) => void): FoundBrush[] {
  const out: FoundBrush[] = [];
  for (let i = 1, count = r.u16(); i <= count && r.left >= 6; i++) {
    const kind = r.u16(), size = r.u32();
    let name = `${i}`;
    try {
      const one = r.part(size);
      one.skip(4);
      const spacing = one.u16() / 100, plain = (more: Partial<StampBrush>): StampBrush => ({ spacing: spacing > 0 ? Math.min(10, spacing) : 0.1, angle: 0, flow: 1, opacity: 1, ...more });
      if (kind === 1) {
        const across = one.u16(), ratio = one.u16() / 100, angle = one.i16(), tip = roundTip(one.u16() / 100);
        out.push({ name, brush: plain({ angle, ratio: Math.min(1, Math.max(0.01, ratio)) }), pics: { tips: [tip] }, size: Math.max(1, across) });
      } else if (kind === 2) {
        if (version === 2) name = one.text().trim() || name;
        one.skip(9);
        const tip = trimmed(tipIn(one));
        if (!tip) throw new Error("empty");
        out.push({ name, brush: plain({}), pics: { tips: [fitted(tip)] }, size: Math.max(tip.w, tip.h) });
      } else throw new Error("unknown brush");
    } catch { fail(name); if (r.at + size > r.end) break; }
  }
  return out;
}

export const isAbr = (b: Uint8Array) => b[0] === 0 && ([1, 2].includes(b[1]!) || ([6, 7, 9, 10].includes(b[1]!) && b[2] === 0 && [1, 2].includes(b[3]!) && String.fromCharCode(...b.subarray(4, 8)) === "8BIM"));

/** The brushes in a `.abr`, each made as it is asked for. `fail`: told the name of one that can't be stamped. Throws when the file isn't one. */
export function* readAbr(bytes: Uint8Array, fail: (name: string) => void): Generator<FoundBrush> {
  if (!isAbr(bytes)) throw new Error("not a Photoshop brush file");
  const r = new Bytes(bytes), version = r.u16();
  if (version < 6) { yield* oldBrushes(r, version, fail); return; }
  const minor = r.u16(), tips = new Map<string, Pic>(), papers = new Map<string, Pic>();
  let list: Settings[] = [], places: Value[] = [];
  /** Each of several, one after another. One that can't be read is passed over. */
  const each = (all: Bytes, read: (one: Bytes) => void) => { while (all.left > 4) { const n = all.u32(), one = all.part(Math.min(n, all.left)); try { read(one); } catch { /* The brush that asks for it says so. */ } all.skip(Math.min(all.left, -n & 3)); } };
  while (r.left >= 12 && r.word(4) === "8BIM") {
    const what = r.word(4), size = r.u32(), its = r.part(Math.min(size, r.left));
    if (what === "samp") each(its, (one) => { const id = one.word(one.u8()); one.skip(minor === 1 ? 10 : 264); tips.set(id, fitted(tipIn(one))); });
    else if (what === "patt") each(its, (one) => { const { id, pic } = paperIn(one); papers.set(id, pic); });
    else if (what === "desc") { its.skip(4); const all = settings(its).Brsh; if (Array.isArray(all)) list = all.filter(isSettings); }
    // The folders, as a list: one opens, brushes in the order above, it closes.
    else if (what === "phry") try { its.skip(4); const all = settings(its).hierarchy; if (Array.isArray(all)) places = all; } catch { /* All in one set, then. */ }
    r.skip(Math.min(r.left, -size & 3));
  }
  const folders: (string | undefined)[] = [], open: string[] = [];
  for (const p of places) if (isSettings(p)) { if (p.is === "Grup") open.push(named(p)); else if (p.is === "groupEnd") open.pop(); else if (p.is === "preset") folders.push(open.join(" / ") || undefined); }
  for (const [i, s] of list.entries()) {
    const name = named(s) || `${i + 1}`;
    try { yield { name, folder: folders[i], ...brushOf(s, tips, papers) }; } catch { fail(name); }
  }
}
