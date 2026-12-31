/** Makes PNG files for the tests. `text`: kept in it, as Krita keeps a brush. */
import { crc32 } from "node:zlib";
import { strToU8, zlibSync } from "fflate";

const part = (kind, data) => {
  const out = new Uint8Array(data.length + 12);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(strToU8(kind), 4);
  out.set(data, 8);
  new DataView(out.buffer).setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8)));
  return out;
};
export const joined = (...all) => new Uint8Array(Buffer.concat(all.map((a) => Uint8Array.from(a))));
/** `rows`: the bytes of each row, with its filter first. */
export function rawPng(w, h, depth, kind, rows, more = []) {
  const head = new Uint8Array(13), v = new DataView(head.buffer);
  v.setUint32(0, w); v.setUint32(4, h); head[8] = depth; head[9] = kind;
  return joined([137, 80, 78, 71, 13, 10, 26, 10], part("IHDR", head), ...more.map(([k, d]) => part(k, d)), part("IDAT", zlibSync(Uint8Array.from(rows))), part("IEND", new Uint8Array()));
}
export function pngOf({ w, h, rgba }, text = {}) {
  const rows = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rows.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  return rawPng(w, h, 8, 6, rows, Object.entries(text).map(([key, value]) => ["zTXt", joined(strToU8(`${key}\0\0`), zlibSync(strToU8(value)))]));
}
