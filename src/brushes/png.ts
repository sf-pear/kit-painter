/** Reading a PNG without a browser's help: its pixels as they are in the file, and the text kept in it (Krita keeps a brush there). */
import { Unzlib, strFromU8, unzlibSync } from "fflate";

export type Picture = { w: number; h: number; /** Straight, four bytes a pixel. */ rgba: Uint8Array };
/** No tip is near this many pixels: past it the file isn't what it says, or won't fit in memory. */
export const MOST_PIXELS = 40_000_000;
const START = [137, 80, 78, 71, 13, 10, 26, 10];
export const isPng = (b: Uint8Array) => START.every((x, i) => b[i] === x);

/** Its parts, by kind, in order. */
function* parts(bytes: Uint8Array): Generator<[string, Uint8Array]> {
  if (!isPng(bytes)) throw new Error("not a PNG");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = view.getUint32(at), kind = strFromU8(bytes.subarray(at + 4, at + 8), true);
    if (at + 12 + size > bytes.length) throw new Error("cut short");
    yield [kind, bytes.subarray(at + 8, at + 8 + size)];
    if (kind === "IEND") return;
    at += 12 + size;
  }
}
/** Unpacked, a piece at a time: past `most` it isn't what it says. */
function opened(packed: Uint8Array, most: number): Uint8Array {
  const all: Uint8Array[] = [];
  let size = 0;
  const z = new Unzlib((piece) => { size += piece.length; if (size > most) throw new Error("too long"); all.push(piece); });
  for (let at = 0; at < packed.length; at += 65536) z.push(packed.subarray(at, at + 65536), at + 65536 >= packed.length);
  const out = new Uint8Array(size);
  let at = 0;
  for (const a of all) { out.set(a, at); at += a.length; }
  return out;
}
/** The text in it, by its key. `most`: how long one may be. */
export function pngText(bytes: Uint8Array, most = 50_000_000): Map<string, string> {
  const out = new Map<string, string>();
  for (const [kind, d] of parts(bytes)) {
    if (kind !== "tEXt" && kind !== "zTXt" && kind !== "iTXt") continue;
    const end = d.indexOf(0), key = strFromU8(d.subarray(0, end), true);
    if (end < 0) continue;
    if (kind === "tEXt") out.set(key, strFromU8(d.subarray(end + 1), true));
    else if (kind === "zTXt") out.set(key, strFromU8(opened(d.subarray(end + 2), most), true));
    else {
      const language = d.indexOf(0, end + 3), word = d.indexOf(0, language + 1), text = d.subarray(word + 1);
      if (language < 0 || word < 0) continue;
      out.set(key, strFromU8(d[end + 1] ? opened(text, most) : text));
    }
  }
  return out;
}

export function readPng(bytes: Uint8Array): Picture {
  let w = 0, h = 0, depth = 0, kind = 0, colours: Uint8Array | undefined, clear: Uint8Array | undefined;
  const packed: Uint8Array[] = [];
  for (const [name, d] of parts(bytes)) {
    if (name === "IHDR") {
      const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
      w = v.getUint32(0); h = v.getUint32(4); depth = d[8]!; kind = d[9]!;
      if (!w || !h || w * h > MOST_PIXELS || d[12] || ![1, 2, 4, 8, 16].includes(depth)) throw new Error("not a PNG that can be read");
    } else if (name === "PLTE") colours = d; else if (name === "tRNS") clear = d; else if (name === "IDAT") packed.push(d);
  }
  const each = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind];
  if (!w || !each || (kind === 3 && !colours)) throw new Error("not a PNG that can be read");
  const joined = new Uint8Array(packed.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of packed) { joined.set(p, at); at += p.length; }
  const row = Math.ceil((w * each * depth) / 8), back = Math.max(1, (each * depth) >> 3), raw = unzlibSync(joined, { out: new Uint8Array((row + 1) * h) });
  if (raw.length < (row + 1) * h) throw new Error("cut short");
  const rgba = new Uint8Array(w * h * 4);
  let above = new Uint8Array(row);
  for (let y = 0; y < h; y++) {
    const how = raw[y * (row + 1)]!, line = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let i = 0; i < row; i++) {
      const a = i >= back ? line[i - back]! : 0, b = above[i]!, c = i >= back ? above[i - back]! : 0;
      let add = 0;
      if (how === 1) add = a; else if (how === 2) add = b; else if (how === 3) add = (a + b) >> 1;
      else if (how === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      if (add) line[i] = line[i]! + add;
    }
    above = line;
    const most = (1 << depth) - 1;
    /** One number of the row: as it is in the file when it is a place in the list of colours, else as 0–255. */
    const get = (n: number) => { if (depth === 8) return line[n]!; if (depth === 16) return line[n * 2]!; const v = (line[(n * depth) >> 3]! >> (8 - depth - ((n * depth) & 7))) & most; return kind === 3 ? v : (v * 255) / most; };
    for (let x = 0, o = y * w * 4; x < w; x++, o += 4) {
      if (kind === 3) { const n = get(x); rgba[o] = colours![n * 3] ?? 0; rgba[o + 1] = colours![n * 3 + 1] ?? 0; rgba[o + 2] = colours![n * 3 + 2] ?? 0; rgba[o + 3] = clear?.[n] ?? 255; }
      else {
        const grey = kind === 0 || kind === 4, r = get(x * each);
        rgba[o] = r; rgba[o + 1] = grey ? r : get(x * each + 1); rgba[o + 2] = grey ? r : get(x * each + 2);
        rgba[o + 3] = kind === 4 ? get(x * each + 1) : kind === 6 ? get(x * each + 3) : 255;
      }
    }
  }
  return { w, h, rgba };
}
